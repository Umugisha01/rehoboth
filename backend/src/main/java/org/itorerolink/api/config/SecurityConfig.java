package org.itorerolink.api.config;

import javax.sql.DataSource;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;
import java.util.ArrayList;

@Configuration
public class SecurityConfig {
    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    UserDetailsService userDetailsService(DataSource dataSource) {
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);
        return username -> jdbc.query(
                """
                        SELECT u.email, u.password_hash, u.enabled, r.role
                        FROM app_users u
                        JOIN app_user_roles r ON r.user_id = u.id
                        WHERE lower(u.email) = lower(?)
                        """,
                result -> {
                    if (!result.next())
                        throw new UsernameNotFoundException("Account was not found.");
                    String email = result.getString("email");
                    String password = result.getString("password_hash");
                    boolean enabled = result.getBoolean("enabled");
                    List<String> authorities = new ArrayList<>();
                    do {
                        authorities.add("ROLE_" + result.getString("role"));
                    } while (result.next());
                    return User.withUsername(email)
                            .password(password)
                            .disabled(!enabled)
                            .authorities(authorities.toArray(String[]::new))
                            .build();
                },
                username);
    }

    @Bean
    DaoAuthenticationProvider authenticationProvider(
            UserDetailsService userDetailsService,
            PasswordEncoder passwordEncoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        return provider;
    }

    @Bean
    AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            DaoAuthenticationProvider authenticationProvider,
            CorsConfigurationSource corsConfigurationSource) throws Exception {
        CookieCsrfTokenRepository csrfRepository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        csrfRepository.setCookiePath("/");
        http
                .authenticationProvider(authenticationProvider)
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfRepository)
                        .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler()))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/health", "/api/auth/csrf", "/api/auth/login").permitAll()
                        .requestMatchers("/api/auth/me", "/api/auth/logout").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/members/**", "/api/dashboard")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_DATA_ENTRY_CLERK")
                        .requestMatchers(HttpMethod.POST, "/api/members/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_DATA_ENTRY_CLERK")
                        .requestMatchers(HttpMethod.GET, "/api/ministries/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_MINISTRY_LEADER", "ROLE_DATA_ENTRY_CLERK")
                        .requestMatchers(HttpMethod.POST, "/api/ministries/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_MINISTRY_LEADER")
                        .requestMatchers(HttpMethod.PUT, "/api/ministries/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_MINISTRY_LEADER")
                        .requestMatchers(HttpMethod.PATCH, "/api/ministries/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_MINISTRY_LEADER")
                        .requestMatchers(HttpMethod.GET, "/api/administration/audit")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_AUDITOR")
                        .requestMatchers(HttpMethod.GET, "/api/administration/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/administration/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN")
                        .requestMatchers(HttpMethod.PATCH, "/api/administration/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/visitors/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_VISITOR_COORDINATOR")
                        .requestMatchers(HttpMethod.POST, "/api/visitors/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_VISITOR_COORDINATOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/visitors/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_VISITOR_COORDINATOR")
                        .requestMatchers(HttpMethod.GET, "/api/pastoral-care/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_PASTORAL_CARE_LEAD")
                        .requestMatchers(HttpMethod.POST, "/api/pastoral-care/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_PASTORAL_CARE_LEAD")
                        .requestMatchers(HttpMethod.PATCH, "/api/pastoral-care/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_PASTORAL_CARE_LEAD")
                        .requestMatchers(HttpMethod.GET, "/api/spiritual-journey/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_DISCIPLESHIP_COORDINATOR")
                        .requestMatchers(HttpMethod.POST, "/api/spiritual-journey/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_DISCIPLESHIP_COORDINATOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/spiritual-journey/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_DISCIPLESHIP_COORDINATOR")
                        .requestMatchers(HttpMethod.GET, "/api/activities/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_ACTIVITY_COORDINATOR")
                        .requestMatchers(HttpMethod.POST, "/api/activities/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_ACTIVITY_COORDINATOR")
                        .requestMatchers(HttpMethod.PUT, "/api/activities/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_ACTIVITY_COORDINATOR")
                        .requestMatchers(HttpMethod.PATCH, "/api/activities/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_ACTIVITY_COORDINATOR")
                        .requestMatchers(HttpMethod.PUT, "/api/spiritual-journey/**")
                        .hasAnyAuthority("ROLE_SUPER_ADMIN", "ROLE_CHURCH_ADMIN", "ROLE_PASTOR",
                                "ROLE_DISCIPLESHIP_COORDINATOR")
                        .requestMatchers("/api/**").denyAll()
                        .anyRequest().denyAll())
                .exceptionHandling(errors -> errors.authenticationEntryPoint(
                        new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())
                .logout(logout -> logout.disable())
                .sessionManagement(session -> session
                        .sessionFixation(fixation -> fixation.changeSessionId())
                        .maximumSessions(5));
        return http.build();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${itorerolink.cors.allowed-origin}") String allowedOrigin) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(List.of(allowedOrigin));
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN"));
        configuration.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", configuration);
        return source;
    }
}
