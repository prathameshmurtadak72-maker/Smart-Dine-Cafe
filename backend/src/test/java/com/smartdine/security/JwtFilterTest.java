package com.smartdine.security;

import com.smartdine.users.Role;
import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class JwtFilterTest {
    private static final String SECRET =
            "test-secret-key-for-smart-dine-auth-tests-32-bytes-minimum";

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void validOwnerTokenCreatesTenantScopedAuthentication() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID restaurantId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        user.setRestaurantId(restaurantId);
        user.setRole(Role.RESTAURANT_OWNER);
        user.setActive(true);
        UserRepository users = mock(UserRepository.class);
        when(users.findById(userId)).thenReturn(Optional.of(user));

        String token = new JwtService(SECRET).issue(user);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        new JwtFilter(new JwtService(SECRET), users).doFilter(request, response,
                (req, res) -> continued.set(true));

        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertTrue(continued.get());
        assertNotNull(authentication);
        assertEquals(new AuthUser(userId, restaurantId), authentication.getPrincipal());
        assertTrue(authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_RESTAURANT_OWNER")));
    }

    @Test
    void deletedUserTokenDoesNotAuthenticateRequest() throws Exception {
        UUID userId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        user.setRole(Role.RESTAURANT_OWNER);
        UserRepository users = mock(UserRepository.class);
        when(users.findById(userId)).thenReturn(Optional.empty());

        String token = new JwtService(SECRET).issue(user);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);

        new JwtFilter(new JwtService(SECRET), users).doFilter(request,
                new MockHttpServletResponse(), (req, res) -> {});

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void changedUserRoleRevokesOldToken() throws Exception {
        UUID userId = UUID.randomUUID();
        User tokenUser = new User();
        tokenUser.setId(userId);
        tokenUser.setRole(Role.RESTAURANT_OWNER);
        User persistedUser = new User();
        persistedUser.setId(userId);
        persistedUser.setRole(Role.KITCHEN);
        persistedUser.setActive(true);
        UserRepository users = mock(UserRepository.class);
        when(users.findById(userId)).thenReturn(Optional.of(persistedUser));

        String token = new JwtService(SECRET).issue(tokenUser);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);

        new JwtFilter(new JwtService(SECRET), users).doFilter(request,
                new MockHttpServletResponse(), (req, res) -> {});

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void previousTokenVersionIsRevokedAfterPasswordChange() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID restaurantId = UUID.randomUUID();
        User tokenUser = new User();
        tokenUser.setId(userId);
        tokenUser.setRestaurantId(restaurantId);
        tokenUser.setRole(Role.KITCHEN);
        tokenUser.setTokenVersion(0);
        User persistedUser = new User();
        persistedUser.setId(userId);
        persistedUser.setRestaurantId(restaurantId);
        persistedUser.setRole(Role.KITCHEN);
        persistedUser.setTokenVersion(1);
        UserRepository users = mock(UserRepository.class);
        when(users.findById(userId)).thenReturn(Optional.of(persistedUser));

        String token = new JwtService(SECRET).issue(tokenUser);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);

        new JwtFilter(new JwtService(SECRET), users).doFilter(request,
                new MockHttpServletResponse(), (req, res) -> {});

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void inactiveUserTokenDoesNotAuthenticateRequest() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID restaurantId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        user.setRestaurantId(restaurantId);
        user.setRole(Role.KITCHEN);
        user.setActive(false);
        UserRepository users = mock(UserRepository.class);
        when(users.findById(userId)).thenReturn(Optional.of(user));

        String token = new JwtService(SECRET).issue(user);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);

        new JwtFilter(new JwtService(SECRET), users).doFilter(request,
                new MockHttpServletResponse(), (req, res) -> {});

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void invalidBearerTokenDoesNotAuthenticateRequest() throws Exception {
        UserRepository users = mock(UserRepository.class);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer not-a-valid-jwt");

        new JwtFilter(new JwtService(SECRET), users).doFilter(request,
                new MockHttpServletResponse(), (req, res) -> {});

        assertNull(SecurityContextHolder.getContext().getAuthentication());
        verifyNoInteractions(users);
    }

    @Test
    void requestWithoutBearerTokenRemainsUnauthenticated() throws Exception {
        new JwtFilter(new JwtService(SECRET), mock(UserRepository.class)).doFilter(
                new MockHttpServletRequest(), new MockHttpServletResponse(), (req, res) -> {});
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }
}
