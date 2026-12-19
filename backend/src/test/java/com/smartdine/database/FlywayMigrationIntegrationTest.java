package com.smartdine.database;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

import java.sql.DriverManager;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named = "RUN_DB_MIGRATION_TESTS", matches = "true")
class FlywayMigrationIntegrationTest {
    private final String url = System.getenv("TEST_DB_URL");
    private final String username = System.getenv("TEST_DB_USERNAME");
    private final String password = System.getenv("TEST_DB_PASSWORD");

    @Test
    void upgradesExistingV7DatabaseToLatestWithoutLosingUsers() throws Exception {
        assertNotNull(url, "TEST_DB_URL must be configured by the integration-test job");
        assertNotNull(username, "TEST_DB_USERNAME must be configured by the integration-test job");
        assertNotNull(password, "TEST_DB_PASSWORD must be configured by the integration-test job");

        Flyway.configure()
                .dataSource(url, username, password)
                .locations("classpath:db/migration")
                .target(MigrationVersion.fromVersion("7"))
                .load()
                .migrate();

        UUID restaurantId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        try (var connection = DriverManager.getConnection(url, username, password);
             var restaurant = connection.prepareStatement(
                     "insert into restaurants(id, name, slug) values (?, ?, ?)");
             var user = connection.prepareStatement(
                     "insert into users(id, restaurant_id, email, password_hash, role) values (?, ?, ?, ?, ?)")) {
            restaurant.setObject(1, restaurantId);
            restaurant.setString(2, "Migration Test Cafe");
            restaurant.setString(3, "migration-test-" + restaurantId.toString().substring(0, 8));
            restaurant.executeUpdate();

            user.setObject(1, userId);
            user.setObject(2, restaurantId);
            user.setString(3, "migration-" + userId + "@example.test");
            user.setString(4, "existing-hash-placeholder");
            user.setString(5, "RESTAURANT_OWNER");
            user.executeUpdate();
        }

        Flyway.configure()
                .dataSource(url, username, password)
                .locations("classpath:db/migration")
                .load()
                .migrate();

        try (var connection = DriverManager.getConnection(url, username, password);
             var query = connection.prepareStatement(
                     "select count(*) from restaurants where id = ?")) {
            query.setObject(1, restaurantId);
            try (var result = query.executeQuery()) {
                assertTrue(result.next());
                assertEquals(1, result.getInt(1), "Existing restaurant must remain after schema upgrade");
            }
        }

        try (var connection = DriverManager.getConnection(url, username, password);
             var query = connection.prepareStatement(
                     "select active, token_version from users where id = ?")) {
            query.setObject(1, userId);
            try (var result = query.executeQuery()) {
                assertTrue(result.next(), "Existing user must remain after schema upgrade");
                assertTrue(result.getBoolean("active"), "Existing accounts must remain active by default");
                assertEquals(0, result.getInt("token_version"), "Existing accounts start at token version zero");
                assertFalse(result.next());
            }
        }
    }
}
