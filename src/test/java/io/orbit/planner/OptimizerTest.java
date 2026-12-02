package io.orbit.planner;

import static org.junit.jupiter.api.Assertions.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.Test;

class OptimizerTest {
  private final Planner planner = new Planner();
  private final Optimizer optimizer = new Optimizer(planner);

  Planner.Pass pass(String name, int priority, String aos, String los) {
    return new Planner.Pass(name, "Chennai", aos, los, 50, 90, 270,
        priority, "UHF", 0, "CANDIDATE", "");
  }
  @Test void weightedScheduleCanOutperformGreedyWithoutAntennaConflicts() throws Exception {
    var c = new ObjectMapper().readValue(
        getClass().getResourceAsStream("/demo.json"), Planner.Config.class);
    var p = List.of(
        pass("A", 9, "2000-06-28T00:00:00Z", "2000-06-28T00:03:00Z"),
        pass("B", 8, "2000-06-28T00:00:00Z", "2000-06-28T00:05:00Z"),
        pass("C", 8, "2000-06-28T00:05:00Z", "2000-06-28T00:10:00Z"));
    var out = optimizer.optimize(c, p);
    assertEquals(2, out.stream().filter(x -> x.antenna() > 0).count());
    assertTrue(out.stream().anyMatch(x -> x.satellite().equals("B") && x.antenna() > 0));
    assertTrue(out.stream().anyMatch(x -> x.satellite().equals("C") && x.antenna() > 0));
    assertTrue(out.stream().noneMatch(x -> x.satellite().equals("A") && x.antenna() > 0));
  }
}
