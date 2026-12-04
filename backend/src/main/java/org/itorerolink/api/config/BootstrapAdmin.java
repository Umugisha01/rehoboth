package org.itorerolink.api.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.UUID;

@Component
public class BootstrapAdmin implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    private final PasswordEncoder passwordEncoder;
    private final String email;
    private final String password;
    private final String displayName;

    public BootstrapAdmin(
        JdbcTemplate jdbc,
        PasswordEncoder passwordEncoder,
        @Value("${itorerolink.bootstrap.email}") String email,
        @Value("${itorerolink.bootstrap.password}") String password,
        @Value("${itorerolink.bootstrap.display-name}") String displayName
    ) {
        this.jdbc = jdbc;
        this.passwordEncoder = passwordEncoder;
        this.email = email;
        this.password = password;
        this.displayName = displayName;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (email.isBlank() && password.isBlank()) return;
        if (email.isBlank() || password.isBlank()) {
            throw new IllegalStateException("Set both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD.");
        }
        if (password.length() < 12) {
            throw new IllegalStateException("BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.");
        }
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        Integer exists = jdbc.queryForObject(
            "SELECT count(*) FROM app_users WHERE lower(email) = lower(?)",
            Integer.class,
            normalizedEmail
        );
        if (exists != null && exists > 0) return;

        UUID userId = UUID.randomUUID();
        jdbc.update(
            "INSERT INTO app_users (id, email, password_hash, display_name) VALUES (?, ?, ?, ?)",
            userId,
            normalizedEmail,
            passwordEncoder.encode(password),
            displayName.trim()
        );
        jdbc.update(
            "INSERT INTO app_user_roles (user_id, role) VALUES (?, 'SUPER_ADMIN')",
            userId
        );
    }
}
