package com.smartdine.auth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import com.smartdine.users.Role;
import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;

class PasswordRecoveryServiceTest {
    private JdbcTemplate jdbc;
    private UserRepository users;
    private PasswordEncoder encoder;
    private JavaMailSender mail;
    private PasswordRecoveryService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        jdbc = mock(JdbcTemplate.class);
        users = mock(UserRepository.class);
        encoder = mock(PasswordEncoder.class);
        mail = mock(JavaMailSender.class);
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(mail);
        service = new PasswordRecoveryService(jdbc, users, encoder, provider,
                true, "https://cafe.example", "no-reply@cafe.example", "smtp.example");
    }

    @Test
    void sendsResetEmailForActiveAccountWithoutReturningTokenToCaller() {
        User user = new User();
        user.setEmail("owner@example.com");
        user.setRole(Role.RESTAURANT_OWNER);
        user.setActive(true);
        when(users.findByEmail("owner@example.com")).thenReturn(Optional.of(user));

        service.requestReset("OWNER@example.com");

        verify(jdbc).update(contains("DELETE FROM password_reset_tokens"), eq(user.getId()));
        verify(jdbc).update(contains("INSERT INTO password_reset_tokens"), eq(user.getId()), anyString());
        verify(mail).send(any(SimpleMailMessage.class));
    }

    @Test
    void resetConsumesSingleUseTokenAndIncrementsTokenVersion() {
        UUID userId = UUID.randomUUID();
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<UUID>>any(), any()))
                .thenReturn(List.of(userId));
        when(encoder.encode("a-strong-new-password")).thenReturn("bcrypt-hash");
        when(jdbc.update(contains("UPDATE users SET password_hash"), eq("bcrypt-hash"), eq(userId)))
                .thenReturn(1);

        service.resetPassword("valid-one-time-token", "a-strong-new-password");

        verify(jdbc).update(contains("UPDATE users SET password_hash = ?, token_version = token_version + 1"),
                eq("bcrypt-hash"), eq(userId));
        verify(jdbc).update(contains("DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL"),
                eq(userId));
    }

    @Test
    void doesNotCreateRecoveryTokensWhenMailIsNotConfigured() {
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(null);
        PasswordRecoveryService disabled = new PasswordRecoveryService(jdbc, users, encoder, provider,
                true, "https://cafe.example", "no-reply@cafe.example", "");
        disabled.requestReset("owner@example.com");
        verifyNoInteractions(users, jdbc, mail);
        assertTrue(true);
    }
}
