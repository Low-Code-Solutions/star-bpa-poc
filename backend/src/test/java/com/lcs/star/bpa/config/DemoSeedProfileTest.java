package com.lcs.star.bpa.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;

/**
 * BPA-139 scenario 3: the demo seed ({@code classpath:db/demo}) is added to Flyway's locations only by the profiles local and showcase. Every other profile, the test profile
 * and no profile at all keep Flyway's default location. No profile named "production" exists in the repo; it is checked here as any profile that is not local or showcase.
 * The real application.yml is loaded (no database, no Camunda).
 */
class DemoSeedProfileTest {

    private static String locationsFor(String... profiles) {
        StringBuilder found = new StringBuilder();
        new ApplicationContextRunner()
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withPropertyValues(profiles.length == 0 ? new String[0] : new String[] {"spring.profiles.active=" + String.join(",", profiles)})
                .run(context -> found.append(context.getEnvironment().getProperty("spring.flyway.locations", "")));
        return found.toString();
    }

    @Test
    void BPA139_demoSeedNeverRunsUnderTestOrProduction() {
        for (String[] profiles : new String[][] {{}, {"test"}, {"qa"}, {"production"}, {"prod"}, {"test", "qa"}}) {
            assertThat(locationsFor(profiles)).as("Flyway locations with profiles " + String.join(",", profiles)).doesNotContain("db/demo");
        }
    }

    @Test
    void BPA139_theDemoSeedIsLoadedByLocalAndShowcase() {
        for (String[] profiles : new String[][] {{"local"}, {"showcase"}, {"local", "qa"}}) {
            assertThat(locationsFor(profiles)).as("Flyway locations with profiles " + String.join(",", profiles)).contains("classpath:db/migration").contains("classpath:db/demo");
        }
    }
}
