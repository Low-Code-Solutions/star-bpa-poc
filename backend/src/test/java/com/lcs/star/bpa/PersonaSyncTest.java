package com.lcs.star.bpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.lcs.star.bpa.adapter.CamundaAdminClient;
import com.lcs.star.bpa.adapter.CamundaIdentityClient;
import com.lcs.star.bpa.config.PersonaFile;
import com.lcs.star.bpa.config.PersonaSync;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer.OrderAnnotation;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;

/** BPA-43 Part B: the S22 persona sync against the integration Camunda (ADR 0005, L2, L9; Q4, Q5); BPA-44: seven personas, no scope; BPA-48: eleven, with project rows. */
@Tag("integration")
@TestMethodOrder(OrderAnnotation.class)
class PersonaSyncTest {

    static final String DEMO_PASSWORD = "demo-pw-for-tests";
    static final String SERVICE_PASSWORD = "service-pw-for-tests";
    /** The password of a bpa-service that existed before the sync (made by hand or by the BPA-25 kit). */
    static final String EXISTING_SERVICE_PASSWORD = "password-set-elsewhere";

    static CamundaAdminClient admin;
    static CamundaIdentityClient identity;
    static JdbcTemplate jdbc;
    static PersonaFile personas;

    @BeforeAll
    static void start() {
        IntegrationCamunda.start();
        admin = new CamundaAdminClient(IntegrationCamunda.restUrl(), IntegrationCamunda.ADMIN, IntegrationCamunda.ADMIN_PASSWORD);
        identity = new CamundaIdentityClient(IntegrationCamunda.restUrl());
        jdbc = IntegrationCamunda.jdbc();
        personas = PersonaFile.load(new ClassPathResource("personas.yaml"));
    }

    static PersonaSync sync() {
        return new PersonaSync(admin, jdbc, personas, DEMO_PASSWORD, SERVICE_PASSWORD);
    }

    @Test
    @Order(1)
    void BPA43_personaSyncAcceptsAnExistingBpaService() {
        // bpa-service made earlier by hand or by the BPA-25 kit, with another password (Q4: left as it is). The integration
        // Camunda is shared by the test classes, so another class may have let the sync create it first.
        if (!admin.userExists("bpa-service")) {
            admin.createUser("bpa-service", EXISTING_SERVICE_PASSWORD, "BPA service (technical)", "bpa-service@example.com");
        }
        String existingPassword = servicePassword();

        sync().sync();

        assertThat(identity.verify("bpa-service", existingPassword)).as("existing password kept").isPresent();
        assertThat(identity.verify("time-method-analyst", DEMO_PASSWORD)).as("the sync still ran to the end").isPresent();
        assertThat(permissionsOf("bpa-service")).containsAllEntriesOf(expectedServicePermissions());
    }

    @Test
    @Order(2)
    void BPA48_personaSyncCreatesTwelvePersonasInTheirGroups() {
        sync().sync();

        // PO decision 2 Nov 2026 (BPA-44): username == Camunda group ID, access by group only. E2-D1 (BPA-48): four more, eleven in all; BPA-122: the twelfth, leadership;
        // line-manager and hr-manager are parked with BPA-71.
        List<String> groupIds = List.of("time-method-analyst", "project-engineer", "production-planner", "production-team", "ppc-team",
                "supervisor", "workpack-owner", "timekeeper", "production-supervisor", "cost-controller", "project-manager", "leadership");
        assertThat(groupIds).hasSize(12);
        assertThat(personas.users()).extracting(PersonaFile.Persona::username).containsExactlyInAnyOrderElementsOf(groupIds);
        for (PersonaFile.Persona persona : personas.users()) {
            var user = identity.verify(persona.username(), DEMO_PASSWORD);
            assertThat(user).as(persona.username() + " logs in with DEMO_PASSWORD").isPresent();
            assertThat(user.get().groups()).as(persona.username() + " groups").containsExactly(persona.username());
        }

        assertThat(jdbc.queryForList("SELECT username FROM bpa.app_user ORDER BY username", String.class))
                .containsExactlyInAnyOrderElementsOf(groupIds); // not ordered: the database collation sorts timekeeper before time-method-analyst
        assertThat(jdbc.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema = 'bpa' AND table_name LIKE '%scope%'",
                String.class)).as("no scope table").isEmpty();
        // BPA-48 (ASSUMPTION, plan Q6): project access for the project-scoped personas, written by the sync from personas.yaml
        assertThat(jdbc.queryForList("SELECT username || ' ' || project_ref FROM bpa.user_project", String.class))
                .containsExactlyInAnyOrder("cost-controller PRJ-140", "production-supervisor PRJ-139", "project-manager PRJ-139", "project-manager PRJ-140",
                        "timekeeper PRJ-139", "time-method-analyst PRJ-139", "time-method-analyst PRJ-140", // BPA-78 (ASSUMPTION): the analyst has both seeded projects, like project-manager
                        // BPA-79 (ASSUMPTION): the six personas that had none see the demo Work Packs, so they have both seeded projects too
                        "project-engineer PRJ-139", "project-engineer PRJ-140", "production-planner PRJ-139", "production-planner PRJ-140", "workpack-owner PRJ-139",
                        "workpack-owner PRJ-140", "ppc-team PRJ-139", "ppc-team PRJ-140", "supervisor PRJ-139", "supervisor PRJ-140", "production-team PRJ-139",
                        "production-team PRJ-140", "leadership PRJ-139", "leadership PRJ-140"); // BPA-122 (ASSUMPTION): leadership has both seeded projects
    }

    @Test
    @Order(3)
    void BPA43_personaSyncIsIdempotent() {
        sync().sync();
        Map<String, Set<String>> permissionsBefore = permissionsOf("bpa-service");
        int authorizationsBefore = admin.authorizations("bpa-service").size();

        sync().sync();
        sync().sync();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.app_user", Integer.class)).isEqualTo(12);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.user_project", Integer.class)).as("project rows are upserted, not doubled").isEqualTo(21); // BPA-122: + the two of leadership; 5 + the analyst's two (BPA-78) + twelve for the six personas that had none (BPA-79)
        assertThat(admin.authorizations("bpa-service")).hasSize(authorizationsBefore);
        assertThat(permissionsOf("bpa-service")).isEqualTo(permissionsBefore);
    }

    @Test
    @Order(4)
    void BPA48_personaSyncDoesNotBringBackAProjectRemovedInThePortal() {
        sync().sync();
        jdbc.update("DELETE FROM bpa.user_project WHERE username = 'project-manager' AND project_ref = 'PRJ-140'"); // as BPA-76 will, in the portal

        sync().sync();

        assertThat(jdbc.queryForList("SELECT project_ref FROM bpa.user_project WHERE username = 'project-manager'", String.class))
                .as("a user that already has project rows is left alone").containsExactly("PRJ-139");
        jdbc.update("INSERT INTO bpa.user_project (username, project_ref, created_by, updated_by) VALUES ('project-manager', 'PRJ-140', 'test', 'test')");
    }

    @Test
    @Order(5)
    void BPA122_personaSyncCreatesLeadership() {
        sync().sync();
        sync().sync();

        var user = identity.verify("leadership", DEMO_PASSWORD);
        assertThat(user).as("leadership logs in with DEMO_PASSWORD").isPresent();
        assertThat(user.get().groups()).containsExactly("leadership");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bpa.app_user WHERE username = 'leadership'", Integer.class)).isEqualTo(1);
        assertThat(permissionsOf("bpa-service")).containsEntry("GROUP:leadership", Set.of("READ"));
        assertThat(jdbc.queryForList("SELECT project_ref FROM bpa.user_project WHERE username = 'leadership' ORDER BY project_ref", String.class))
                .as("BPA-122 (ASSUMPTION): both seeded projects").containsExactly("PRJ-139", "PRJ-140");
    }

    /** BPA-25 comment 10420 (shown to work, not proven minimal), plus RESOURCE CREATE so the app can auto-deploy the models (ASSUMPTION), plus GROUP READ on the two notified groups (BPA-16, ASSUMPTION). */
    static Map<String, Set<String>> expectedServicePermissions() {
        Set<String> process = Set.of("READ_USER_TASK", "UPDATE_USER_TASK", "COMPLETE_USER_TASK", "UPDATE_PROCESS_INSTANCE", "CREATE_PROCESS_INSTANCE");
        Map<String, Set<String>> expected = new java.util.HashMap<>(Map.of(
                "PROCESS_DEFINITION:Process_PPC_WorkPackAssignment", process,
                "PROCESS_DEFINITION:Process_PPC_WorkerReassignment", process,
                "PROCESS_DEFINITION:Process_PPC_DrawingRevisionNotice", process,
                "PROCESS_DEFINITION:Process_PPC_TimesheetToProgress", process, // BPA-49 (ASSUMPTION): started by the WorkPackAssigned message
                "PROCESS_DEFINITION:Process_PPC_WeeklyProgressPeriod", process, // BPA-58 (ASSUMPTION): its jobs are activated by bpa-service
                "DECISION_DEFINITION:Decision_HoursWithinBudget", Set.of("CREATE_DECISION_INSTANCE"), // BPA-50 (ASSUMPTION): evaluated at every hour-line save
                "MESSAGE:*", Set.of("CREATE"),
                "RESOURCE:*", Set.of("CREATE"),
                // BPA-16: reads the members of the two groups that receive a drawing-revision notice (probe: without it the search answers an empty list)
                "GROUP:workpack-owner", Set.of("READ"),
                "GROUP:project-engineer", Set.of("READ")));
        expected.put("GROUP:cost-controller", Set.of("READ")); // BPA-64: reads the members of the group that receives the man-hour variance alert
        expected.put("GROUP:project-manager", Set.of("READ")); // BPA-65: reads the members of the group that receives the cost variance alert
        expected.put("GROUP:timekeeper", Set.of("READ")); // BPA-74: reads the members of the three groups that receive an hours reminder
        expected.put("GROUP:production-supervisor", Set.of("READ"));
        expected.put("GROUP:ppc-team", Set.of("READ"));
        expected.put("GROUP:time-method-analyst", Set.of("READ")); // BPA-76: reads the members of the four groups left, for the users list of the PPC Team
        expected.put("GROUP:production-planner", Set.of("READ"));
        expected.put("GROUP:supervisor", Set.of("READ"));
        expected.put("GROUP:production-team", Set.of("READ"));
        expected.put("GROUP:leadership", Set.of("READ")); // BPA-122: reads the members of the twelfth group, for the users list of the PPC Team
        expected.put("DECISION_DEFINITION:Decision_CostVariance", Set.of("CREATE_DECISION_INSTANCE")); // BPA-65 (ASSUMPTION): evaluated by the daily close cost check
        return expected;
    }

    /** Whichever password the shared bpa-service has: the sync's, or the one it had before the sync. */
    static String servicePassword() {
        return identity.verify("bpa-service", SERVICE_PASSWORD).isPresent() ? SERVICE_PASSWORD : EXISTING_SERVICE_PASSWORD;
    }

    static Map<String, Set<String>> permissionsOf(String owner) {
        return admin.authorizations(owner).stream().collect(Collectors.toMap(
                a -> a.resourceType() + ":" + a.resourceId(), CamundaAdminClient.Authorization::permissionTypes,
                (a, b) -> { throw new IllegalStateException("two authorizations for one resource: " + a + ", " + b); }));
    }
}
