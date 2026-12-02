package io.orbit.planner;

import java.time.Instant;
import java.util.*;
import org.springframework.stereotype.Service;

/** Exact weighted contact selection per connected conflict component up to 18 windows.
 * For larger components the original priority-first allocator is used as a fallback.
 * This is not a globally optimal general-purpose mission scheduler.
 */
@Service
public class Optimizer {
  private static final int EXACT_LIMIT = 18;
  private final Planner planner;
  public Optimizer(Planner planner) { this.planner = planner; }

  private static boolean clash(Planner.Pass a, Planner.Pass b) {
    return Planner.overlaps(a.aos(), a.los(), b.aos(), b.los()) &&
        (a.station().equals(b.station()) || a.satellite().equals(b.satellite()));
  }
  private static double value(Planner.Pass p) {
    return p.priority() * (Instant.parse(p.los()).toEpochMilli() -
        Instant.parse(p.aos()).toEpochMilli());
  }
  private static boolean eligible(Planner.Config c, Planner.Pass p) {
    var st = c.stations().stream().filter(s -> s.name().equals(p.station())).findFirst()
        .orElseThrow();
    return st.band().trim().equalsIgnoreCase(p.band().trim()) &&
        c.maintenance().stream().noneMatch(m -> m.station().equals(p.station()) &&
            Planner.overlaps(p.aos(), p.los(), m.start(), m.end()));
  }
  private static Planner.Pass assigned(Planner.Pass p, int antenna, String reason) {
    return new Planner.Pass(p.satellite(), p.station(), p.aos(), p.los(),
        p.maxElevation(), p.riseAzimuth(), p.setAzimuth(), p.priority(), p.band(),
        antenna, antenna > 0 ? "SCHEDULED" : "REJECTED", reason);
  }
  public List<Planner.Pass> optimize(Planner.Config config, List<Planner.Pass> candidates) {
    planner.validate(config);
    List<Planner.Pass> usable = candidates.stream().filter(p -> eligible(config, p)).toList();
    Map<Planner.Pass, Planner.Pass> output = new HashMap<>();
    for (var p : candidates) if (!eligible(config, p)) {
      var st = config.stations().stream().filter(s -> s.name().equals(p.station())).findFirst().orElseThrow();
      output.put(p, assigned(p, 0,
          !st.band().trim().equalsIgnoreCase(p.band().trim())
              ? "Incompatible frequency band" : "Station maintenance"));
    }
    Set<Planner.Pass> unseen = new HashSet<>(usable);
    while (!unseen.isEmpty()) {
      var first = unseen.iterator().next();
      List<Planner.Pass> component = new ArrayList<>();
      var queue = new ArrayDeque<Planner.Pass>();
      queue.add(first);
      unseen.remove(first);
      while (!queue.isEmpty()) {
        var p = queue.removeFirst();
        component.add(p);
        for (var q : new ArrayList<>(unseen)) if (clash(p, q)) {
          unseen.remove(q);
          queue.add(q);
        }
      }
      if (component.size() > EXACT_LIMIT) {
        var scheduled = planner.schedule(config, component);
        for (var p : component) {
          var match = scheduled.stream()
              .filter(q -> q.satellite().equals(p.satellite()) &&
                  q.station().equals(p.station()) &&
                  q.aos().equals(p.aos()) && q.los().equals(p.los()))
              .findFirst().orElseThrow();
          output.put(p, match);
        }
      } else {
        component.sort(Comparator.comparingInt(Planner.Pass::priority).reversed()
            .thenComparing(Planner.Pass::aos).thenComparing(Planner.Pass::satellite));
        var search = new Search(config, component);
        search.solve(0, 0);
        for (int i = 0; i < component.size(); i++) {
          var p = component.get(i);
          int antenna = search.best[i];
          output.put(p, assigned(p, antenna, antenna > 0
              ? "Weighted airtime optimization" : "Resource conflict / optimization objective"));
        }
      }
    }
    List<Planner.Pass> result = new ArrayList<>();
    for (var p : candidates) result.add(output.get(p));
    result.sort(Comparator.comparing(Planner.Pass::aos));
    return result;
  }

  static class Search {
    final Planner.Config config;
    final List<Planner.Pass> candidates;
    final int[] current;
    final int[] best;
    double bestScore = -1;
    final double[] remaining;

    Search(Planner.Config config, List<Planner.Pass> candidates) {
      this.config = config; this.candidates = candidates;
      current = new int[candidates.size()];
      best = new int[candidates.size()];
      remaining = new double[candidates.size() + 1];
      for (int i = candidates.size() - 1; i >= 0; i--)
        remaining[i] = remaining[i + 1] + value(candidates.get(i));
    }
    void solve(int i, double score) {
      if (score + remaining[i] <= bestScore) return;
      if (i == candidates.size()) {
        if (score > bestScore) {
          bestScore = score;
          System.arraycopy(current, 0, best, 0, current.length);
        }
        return;
      }
      var p = candidates.get(i);
      int capacity = config.stations().stream().filter(s -> s.name().equals(p.station()))
          .findFirst().orElseThrow().antennas();
      boolean satelliteFree = true;
      for (int j = 0; j < i; j++)
        if (current[j] > 0 && p.satellite().equals(candidates.get(j).satellite())
            && Planner.overlaps(p.aos(), p.los(), candidates.get(j).aos(), candidates.get(j).los()))
          satelliteFree = false;
      if (satelliteFree) for (int antenna = 1; antenna <= capacity; antenna++) {
        boolean free = true;
        for (int j = 0; j < i; j++) if (current[j] == antenna &&
            p.station().equals(candidates.get(j).station()) &&
            Planner.overlaps(p.aos(), p.los(), candidates.get(j).aos(), candidates.get(j).los())) {
          free = false; break;
        }
        if (free) {
          current[i] = antenna;
          solve(i + 1, score + value(p));
          current[i] = 0;
          break; // Symmetric antennas: try the first available one.
        }
      }
      solve(i + 1, score);
    }
  }
}
