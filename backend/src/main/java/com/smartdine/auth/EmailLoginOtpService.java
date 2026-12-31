package com.smartdine.auth;

import com.smartdine.security.JwtService;
import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class EmailLoginOtpService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JwtService jwt;
    private final JavaMailSender mail;
    private final boolean enabled;
    private final String fromAddress;

    public EmailLoginOtpService(JdbcTemplate jdbc, UserRepository users, PasswordEncoder passwords,
            JwtService jwt, ObjectProvider<JavaMailSender> mailProvider,
            @Value("${app.email-otp.enabled:false}") boolean enabled,
            @Value("${app.mail-from:no-reply@smartdine.local}") String fromAddress,
            @Value("${spring.mail.host:}") String mailHost) {
        this.jdbc = jdbc;
        this.users = users;
        this.passwords = passwords;
        this.jwt = jwt;
        this.mail = mailProvider.getIfAvailable();
        this.enabled = enabled && mailHost != null && !mailHost.isBlank() && this.mail != null;
        this.fromAddress = fromAddress;
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public UUID request(String email, String password) {
        if (!enabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Email OTP is not configured yet. Password login remains available.");
        User user = users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                .filter(User::isActive)
                .filter(u -> passwords.matches(password, u.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Invalid email or password"));

        jdbc.update("DELETE FROM email_login_otps WHERE user_id = ? OR expires_at < CURRENT_TIMESTAMP",
                user.getId());
        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        UUID challengeId = UUID.randomUUID();
        jdbc.update("INSERT INTO email_login_otps (id,user_id,otp_hash,expires_at) " +
                "VALUES (?,?,?,CURRENT_TIMESTAMP + INTERVAL '5 minutes')",
                challengeId, user.getId(), sha256(challengeId + ":" + code));
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromAddress);
            message.setTo(user.getEmail());
            message.setSubject("Smart Dine sign-in verification code");
            message.setText("Your Smart Dine verification code is " + code +
                    ". It expires in 5 minutes. If you did not try to sign in, ignore this email.");
            mail.send(message);
        } catch (RuntimeException ex) {
            jdbc.update("DELETE FROM email_login_otps WHERE id = ?", challengeId);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Could not send verification email. Please try password login or try again later.");
        }
        return challengeId;
    }

    @Transactional(noRollbackFor = ResponseStatusException.class)
    public String verify(UUID challengeId, String code) {
        if (challengeId == null) throw invalidCode();
        var rows = jdbc.query("SELECT user_id, otp_hash, attempts FROM email_login_otps " +
                "WHERE id = ? AND consumed_at IS NULL AND expires_at > CURRENT_TIMESTAMP FOR UPDATE",
                (rs, n) -> new OtpRow(UUID.fromString(rs.getString("user_id")),
                        rs.getString("otp_hash"), rs.getInt("attempts")), challengeId);
        if (rows.isEmpty()) throw invalidCode();
        OtpRow row = rows.get(0);
        if (row.attempts() >= 5) {
            jdbc.update("DELETE FROM email_login_otps WHERE id = ?", challengeId);
            throw invalidCode();
        }
        String expected = sha256(challengeId + ":" + code);
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                row.hash().getBytes(StandardCharsets.US_ASCII))) {
            jdbc.update("UPDATE email_login_otps SET attempts = attempts + 1 WHERE id = ?", challengeId);
            throw invalidCode();
        }
        int consumed = jdbc.update("UPDATE email_login_otps SET consumed_at = CURRENT_TIMESTAMP " +
                "WHERE id = ? AND consumed_at IS NULL", challengeId);
        if (consumed != 1) throw invalidCode();
        User user = users.findById(row.userId()).filter(User::isActive).orElseThrow(this::invalidCode);
        return jwt.issue(user);
    }

    private String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("Secure OTP hashing is unavailable.", ex);
        }
    }

    private ResponseStatusException invalidCode() {
        return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Verification code is invalid or expired.");
    }

    private record OtpRow(UUID userId, String hash, int attempts) {}
}
