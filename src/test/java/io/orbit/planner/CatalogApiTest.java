package io.orbit.planner;

import static org.junit.jupiter.api.Assertions.*;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class CatalogApiTest {
  private static final String L1 =
      "1 00005U 58002B   00179.78495062  .00000023  00000-0  28098-4 0  4753";
  private static final String L2 =
      "2 00005  34.2682 348.7242 1859667 331.7664  19.3264 10.82419157413667";
  @Test void readsNamedTleWithoutNetwork() {
    var e = CatalogApi.parse(5, "VANGUARD 1\n" + L1 + "\n" + L2 + "\n", Instant.EPOCH);
    assertEquals(5, e.noradId());
    assertEquals("VANGUARD 1", e.name());
    assertEquals(L1, e.line1());
    assertEquals("1970-01-01T00:00:00Z", e.fetchedAt());
  }
  @Test void rejectsMismatchedAndUnparseableResponses() {
    assertThrows(IllegalArgumentException.class,
        () -> CatalogApi.parse(6, L1 + "\n" + L2, Instant.EPOCH));
    assertThrows(IllegalArgumentException.class,
        () -> CatalogApi.parse(5, "NO GP DATA FOUND", Instant.EPOCH));
  }
}
