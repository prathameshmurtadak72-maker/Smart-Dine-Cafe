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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class StaffControllerTest {
    private UserRepository users;
    private PasswordEncoder passwords;
    private StaffController controller;
    private UUID restaurantId;
    private AuthUser owner;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        passwords = mock(PasswordEncoder.class);
        controller = new StaffController(users, passwords);
        restaurantId = UUID.randomUUID();
        owner = new AuthUser(UUID.randomUUID(), restaurantId);
    }

    @Test
    void staffListExcludesOwnerAccounts() {
        User ownerAccount = new User();
        ownerAccount.setEmail("owner@example.com");
        ownerAccount.setRole(Role.RESTAURANT_OWNER);
        User kitchenAccount = new User();
        kitchenAccount.setEmail("kitchen@example.com");
        kitchenAccount.setRole(Role.KITCHEN);
        when(users.findAllByRestaurantIdOrderByEmail(restaurantId))
                .thenReturn(java.util.List.of(ownerAccount, kitchenAccount));

        var result = controller.list(owner);

        assertEquals(1, result.size());
        assertEquals("kitchen@example.com", result.get(0).email());
    }

    @Test
    void createStaffBindsAccountToOwnersRestaurantAndHashesPassword() {
        when(users.existsByEmail("chef@example.com")).thenReturn(false);
        when(passwords.encode("strong-pass-123")).thenReturn("hashed");
        when(users.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = controller.create(owner,
                new StaffController.CreateStaffRequest("Chef@Example.com", "strong-pass-123", Role.KITCHEN));

        assertEquals("chef@example.com", result.email());
        assertEquals(Role.KITCHEN, result.role());
        assertTrue(result.active());
        var captor = org.mockito.ArgumentCaptor.forClass(User.class);
        verify(users).save(captor.capture());
        assertEquals(restaurantId, captor.getValue().getRestaurantId());
        assertEquals("hashed", captor.getValue().getPasswordHash());
    }

    @Test
    void createStaffRejectsDuplicateEmail() {
        when(users.existsByEmail("chef@example.com")).thenReturn(true);
        var error = assertThrows(ResponseStatusException.class, () -> controller.create(owner,
                new StaffController.CreateStaffRequest("chef@example.com", "strong-pass-123", Role.KITCHEN)));
        assertEquals(HttpStatus.CONFLICT, error.getStatusCode());
        verify(users, never()).save(any(User.class));
    }

    @Test
    void keepingSameStaffRoleDoesNotIncrementTokenVersion() {
        UUID staffId = UUID.randomUUID();
        User staff = new User();
        staff.setId(staffId);
        staff.setRestaurantId(restaurantId);
        staff.setRole(Role.KITCHEN);
        staff.setTokenVersion(3);
        when(users.findByIdAndRestaurantId(staffId, restaurantId)).thenReturn(Optional.of(staff));
        when(users.save(staff)).thenReturn(staff);

        var result = controller.updateRole(owner, staffId,
                new StaffController.UpdateStaffRoleRequest(Role.KITCHEN));

        assertEquals(Role.KITCHEN, result.role());
        assertEquals(3, staff.getTokenVersion());
        verify(users).save(staff);
    }

    @Test
    void ownerPasswordResetHashesNewPasswordAndRevokesExistingSessions() {
        UUID staffId = UUID.randomUUID();
        User staff = new User();
        staff.setId(staffId);
        staff.setRestaurantId(restaurantId);
        staff.setRole(Role.KITCHEN);
        staff.setTokenVersion(2);
        when(users.findByIdAndRestaurantId(staffId, restaurantId)).thenReturn(Optional.of(staff));
        when(passwords.encode("temporary-new-pass")).thenReturn("new-hash");
        when(users.save(staff)).thenReturn(staff);

        var result = controller.resetPassword(owner, staffId,
                new StaffController.ResetStaffPasswordRequest("temporary-new-pass"));

        assertEquals("new-hash", staff.getPasswordHash());
        assertEquals(3, staff.getTokenVersion());
        assertEquals(Role.KITCHEN, result.role());
        verify(users).save(staff);
    }


    @Test
    void changingStaffRoleRevokesPreviousRoleSession() {
        UUID staffId = UUID.randomUUID();
        User staff = new User();
        staff.setId(staffId);
        staff.setRestaurantId(restaurantId);
        staff.setRole(Role.KITCHEN);
        staff.setTokenVersion(3);
        when(users.findByIdAndRestaurantId(staffId, restaurantId)).thenReturn(Optional.of(staff));
        when(users.save(staff)).thenReturn(staff);

        var result = controller.updateRole(owner, staffId,
                new StaffController.UpdateStaffRoleRequest(Role.MANAGER));

        assertEquals(Role.MANAGER, result.role());
        assertEquals(4, staff.getTokenVersion());
        verify(users).save(staff);
    }

    @Test
    void reactivatingStaffIncrementsTokenVersionSoOldSessionsStayRevoked() {
        UUID staffId = UUID.randomUUID();
        User staff = new User();
        staff.setId(staffId);
        staff.setRestaurantId(restaurantId);
        staff.setRole(Role.KITCHEN);
        staff.setActive(false);
        staff.setTokenVersion(4);
        when(users.findByIdAndRestaurantId(staffId, restaurantId)).thenReturn(Optional.of(staff));
        when(users.save(staff)).thenReturn(staff);

        var result = controller.updateActive(owner, staffId,
                new StaffController.UpdateStaffActiveRequest(true));

        assertTrue(result.active());
        assertEquals(5, staff.getTokenVersion());
        verify(users).save(staff);
    }

    @Test
    void cannotManageStaffFromAnotherRestaurant() {
        UUID otherRestaurant = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        when(users.findByIdAndRestaurantId(staffId, restaurantId)).thenReturn(Optional.empty());
        var error = assertThrows(ResponseStatusException.class, () -> controller.updateActive(
                owner, staffId, new StaffController.UpdateStaffActiveRequest(false)));
        assertEquals(HttpStatus.NOT_FOUND, error.getStatusCode());
    }

    @Test
    void ownerAccountCannotBeChangedThroughStaffEndpoint() {
        UUID ownerId = UUID.randomUUID();
        User ownerAccount = new User();
        ownerAccount.setId(ownerId);
        ownerAccount.setRestaurantId(restaurantId);
        ownerAccount.setRole(Role.RESTAURANT_OWNER);
        when(users.findByIdAndRestaurantId(ownerId, restaurantId)).thenReturn(Optional.of(ownerAccount));
        var error = assertThrows(ResponseStatusException.class, () -> controller.updateActive(
                owner, ownerId, new StaffController.UpdateStaffActiveRequest(false)));
        assertEquals(HttpStatus.FORBIDDEN, error.getStatusCode());
    }
}
