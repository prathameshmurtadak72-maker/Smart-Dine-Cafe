package com.smartdine.users;

import com.smartdine.security.AuthUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;
import java.util.Optional;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class PasswordControllerTest {
    private UserRepository users;
    private PasswordEncoder passwords;
    private PasswordController controller;
    private User user;
    private AuthUser auth;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        passwords = mock(PasswordEncoder.class);
        controller = new PasswordController(users, passwords);
        user = new User();
        user.setId(UUID.randomUUID());
        user.setRole(Role.KITCHEN);
        user.setPasswordHash("old-hash");
        user.setActive(true);
        auth = new AuthUser(user.getId(), UUID.randomUUID());
        when(users.findById(user.getId())).thenReturn(Optional.of(user));
    }

    @Test
    void changesPasswordOnlyAfterCurrentPasswordVerification() {
        when(passwords.matches("old-password", "old-hash")).thenReturn(true);
        when(passwords.encode("new-password-123")).thenReturn("new-hash");
        when(users.save(user)).thenReturn(user);

        var result = controller.change(auth,
                new PasswordController.ChangePasswordRequest("old-password", "new-password-123"));

        assertEquals("Password updated. Sign in again on your other devices.", result.message());
        assertEquals("new-hash", user.getPasswordHash());
        assertEquals(1, user.getTokenVersion());
        verify(users).save(user);
    }

    @Test
    void rejectsIncorrectCurrentPassword() {
        when(passwords.matches("wrong-password", "old-hash")).thenReturn(false);
        var error = assertThrows(ResponseStatusException.class, () -> controller.change(auth,
                new PasswordController.ChangePasswordRequest("wrong-password", "new-password-123")));
        assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        verify(users, never()).save(any(User.class));
    }

    @Test
    void disabledAccountCannotChangePassword() {
        user.setActive(false);
        var error = assertThrows(ResponseStatusException.class, () -> controller.change(auth,
                new PasswordController.ChangePasswordRequest("old-password", "new-password-123")));
        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
        verifyNoInteractions(passwords);
    }
}
