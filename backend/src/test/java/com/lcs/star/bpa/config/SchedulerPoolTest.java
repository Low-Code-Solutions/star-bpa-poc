package com.lcs.star.bpa.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

/**
 * BPA-147 review finding (QA, 4 Dec 2026): Spring's default scheduler has ONE thread, and the live stream's task poll and heartbeat now share it with the month lock job (00:10) and the daily
 * cost check (06:00). A poll that waits for a slow engine must not hold those jobs back, so the scheduler has more than one thread. This reads the shipped application.yml; it needs no database.
 */
class SchedulerPoolTest {

    @Test
    void BPA147_theSchedulerHasMoreThanOneThreadSoALongPollCannotHoldBackTheNightlyJobs() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties properties = yaml.getObject();

        assertThat(properties).isNotNull();
        assertThat(Integer.parseInt(properties.getProperty("spring.task.scheduling.pool.size", "1"))).isGreaterThanOrEqualTo(2);
    }
}
