package org.itorerolink.api.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthenticationManager authenticationManager;
    private final JdbcTemplate jdbc;
    private final SecurityContextRepository contextRepository = new HttpSessionSecurityContextRepository();

    public AuthController(AuthenticationManager authenticationManager, JdbcTemplate jdbc) {
        this.authenticationManager = authenticationManager;
        this.jdbc = jdbc;
    }

    @GetMapping("/csrf")
    Map<String, String> csrf(CsrfToken csrfToken) {
        return Map.of("token", csrfToken.getToken());
    }

    @PostMapping("/login")
    Map<String, Object> login(
        @Valid @RequestBody LoginRequest input,
        HttpServletRequest request,
        HttpServletResponse response
    ) {
        Authentication authentication = authenticationManager.authenticate(
            UsernamePasswordAuthenticationToken.unauthenticated(
                input.email().trim().toLowerCase(Locale.ROOT),
                input.password()
            )
        );
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        request.getSession(true);
        request.changeSessionId();
        contextRepository.saveContext(context, request, response);
        jdbc.update("UPDATE app_users SET last_login_at = now() WHERE lower(email) = lower(?)", authentication.getName());
        jdbc.update(
            """
            INSERT INTO audit_logs (actor_id, action, entity_type)
            SELECT id, 'USER_LOGIN', 'USER' FROM app_users WHERE lower(email) = lower(?)
            """,
            authentication.getName()
        );
        return userResponse(authentication);
    }

    @GetMapping("/me")
    Map<String, Object> me(Authentication authentication) {
        return userResponse(authentication);
    }

    @PostMapping("/logout")
    Map<String, String> logout(HttpServletRequest request) {
        SecurityContextHolder.clearContext();
        HttpSession session = request.getSession(false);
        if (session != null) session.invalidate();
        return Map.of("status", "signed out");
    }

    private Map<String, Object> userResponse(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in is required.");
        }
        String email = authentication.getName();
        List<String> roles = authentication.getAuthorities().stream()
            .map(authority -> authority.getAuthority())
            .sorted()
            .toList();
        String displayName = jdbc.query(
            "SELECT display_name FROM app_users WHERE lower(email) = lower(?)",
            result -> result.next() ? result.getString(1) : email,
            email
        );
        return Map.of("email", email, "displayName", displayName, "roles", roles);
    }

    public record LoginRequest(
        @NotBlank @Email String email,
        @NotBlank String password
    ) {}
}
