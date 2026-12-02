package io.orbit.planner;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.concurrent.ConcurrentHashMap;
import org.orekit.propagation.analytical.tle.TLE;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** A fixed-origin, rate-limited-to-cache proxy for public CelesTrak GP TLE data.
 * TLE supports only five-digit NORAD catalogue IDs; use OMM for larger IDs.
 */
@RestController
@RequestMapping("/api/catalog")
public class CatalogApi {
  public record Entry(int noradId, String name, String line1, String line2, String epoch,
                      String source, String fetchedAt) {}
  private record Cached(Entry entry, Instant expiry) {}
  private final ConcurrentHashMap<Integer, Cached> cache = new ConcurrentHashMap<>();
  private final HttpClient http = HttpClient.newBuilder()
      .connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NEVER).build();

  @GetMapping
  public Entry lookup(@RequestParam int noradId) {
    if (noradId < 1 || noradId > 99999)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
          "Classic TLE supports NORAD IDs from 1 to 99999; use OMM for newer objects");
    var cached = cache.get(noradId);
    if (cached != null && Instant.now().isBefore(cached.expiry())) return cached.entry();
    var uri = URI.create("https://celestrak.org/NORAD/elements/gp.php?CATNR="
        + noradId + "&FORMAT=TLE");
    var request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(8))
        .header("User-Agent", "SatelliteMissionPlanner/2.1 (educational GP viewer)")
        .GET().build();
    try {
      var response = http.send(request, HttpResponse.BodyHandlers.ofString());
      if (response.statusCode() != 200)
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
            "CelesTrak returned HTTP " + response.statusCode());
      if (response.body().length() > 4096)
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Unexpected catalog response");
      Entry entry;
      try { entry = parse(noradId, response.body(), Instant.now()); }
      catch (IllegalArgumentException ex) {
        throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, ex.getMessage(), ex);
      }
      cache.put(noradId, new Cached(entry, Instant.now().plus(Duration.ofHours(2))));
      return entry;
    } catch (ResponseStatusException ex) {
      throw ex;
    } catch (InterruptedException ex) {
      Thread.currentThread().interrupt();
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Catalog request interrupted", ex);
    } catch (Exception ex) {
      throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Could not retrieve catalog data", ex);
    }
  }

  static Entry parse(int requested, String body, Instant fetchedAt) {
    var lines = Arrays.stream(body.strip().split("\\R"))
        .map(String::strip).filter(s -> !s.isEmpty()).toList();
    if (lines.size() != 2 && lines.size() != 3)
      throw new IllegalArgumentException("Expected exactly one complete TLE");
    String name = lines.size() == 3 ? lines.get(0).replaceFirst("^0 ", "") : "NORAD " + requested;
    String l1 = lines.get(lines.size() - 2), l2 = lines.get(lines.size() - 1);
    if (!TLE.isFormatOK(l1, l2) || !l1.substring(2, 7).equals(l2.substring(2, 7))
        || Integer.parseInt(l1.substring(2, 7).trim()) != requested)
      throw new IllegalArgumentException("CelesTrak response contains an invalid or mismatched TLE");
    int yy = Integer.parseInt(l1.substring(18, 20));
    int year = yy < 57 ? 2000 + yy : 1900 + yy;
    double days = Double.parseDouble(l1.substring(20, 32));
    var epoch = java.time.LocalDate.of(year, 1, 1).atStartOfDay()
        .plusNanos(Math.round((days - 1) * 86_400_000_000_000.0))
        .toInstant(java.time.ZoneOffset.UTC).toString();
    return new Entry(requested, name, l1, l2, epoch,
        "CelesTrak GP (public orbital elements)", fetchedAt.toString());
  }
}
