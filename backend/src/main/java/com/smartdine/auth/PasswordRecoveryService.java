package com.smartdine.auth;

import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

@Service
public class PasswordRecoveryService {
    private static final Logger log = LoggerFactory.getLogger(PasswordRecoveryService.class);
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Duration TOKEN_LIFETIME = Duration.ofMinutes(15);

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JavaMailSender mail;
    private final boolean enabled;
    private final String frontendUrl;
    private final String fromAddress;

    public PasswordRecoveryService(JdbcTemplate jdbc, UserRepository users,
            PasswordEncoder passwords, ObjectProvider<JavaMailSender> mailProvider,
            @Value("${app.password-reset.enabled:false}") boolean enabled,
            @Value("${app.frontend-url:http://localhost:5177}") String frontendUrl,
            @Value("${app.mail-from:no-reply@smartdine.local}") String fromAddress,
            @Value("${spring.mail.host:}") String mailHost) {
        this.jdbc = jdbc;
        this.users = users;
        this.passwords = passwords;
        this.mail = mailProvider.getIfAvailable();
        this.enabled = enabled && mailHost != null && !mailHost.isBlank() && this.mail != null;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
        this.fromAddress = fromAddress;
    }

    @Transactional
    public void requestReset(String email) {
        if (!enabled || mail == null) return;
        users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(User::isActive)
                .ifPresent(user -> {
                    String token = newToken();
                    String hash = sha256(token);
                    String restaurantName = jdbc.queryForList(
                            "SELECT name FROM restaurants WHERE id = ?", String.class, user.getRestaurantId())
                            .stream().findFirst().orElse("Your Restaurant");
                    jdbc.update("DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL",
                            user.getId());
                    jdbc.update("INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) " +
                            "VALUES (gen_random_uuid(), ?, ?, CURRENT_TIMESTAMP + INTERVAL '15 minutes')",
                            user.getId(), hash);
                    try {
                        SimpleMailMessage message = new SimpleMailMessage();
                        message.setFrom(fromAddress);
                        message.setTo(user.getEmail());
                        message.setSubject(restaurantName + " account recovery");
                        message.setText("A password reset was requested for your " + restaurantName + " account. " +
                                "Open this link within 15 minutes to set a new password: " +
                                frontendUrl + "/reset-password?token=" + token +
                                "\n\nIf you did not request this, ignore this email. Your password will not change.");
                        mail.send(message);
                    } catch (RuntimeException ex) {
                        jdbc.update("DELETE FROM password_reset_tokens WHERE token_hash = ?", hash);
                        log.warn("Password recovery email could not be sent; reset token invalidated.");
                    }
                });
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank() || rawToken.length() > 256) {
            throw invalidToken();
        }
        String hash = sha256(rawToken);
        List<java.util.UUID> ids = jdbc.query(
                "UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP " +
                "WHERE token_hash = ? AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP " +
                "RETURNING user_id",
                (rs, row) -> java.util.UUID.fromString(rs.getString(1)), hash);
        if (ids.size() != 1) throw invalidToken();

        int updated = jdbc.update("UPDATE users SET password_hash = ?, token_version = token_version + 1 " +
                "WHERE id = ? AND active = TRUE",
                passwords.encode(newPassword), ids.get(0));
        if (updated != 1) throw invalidToken();
        jdbc.update("DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL", ids.get(0));
    }

    private ResponseStatusException invalidToken() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,
                "Reset link is invalid or expired. Request a new password reset link.");
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Secure token hashing is unavailable.", ex);
        }
    }
}
