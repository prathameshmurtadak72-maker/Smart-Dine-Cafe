package com.smartdine.security;

import com.smartdine.users.Role;
import com.smartdine.users.User;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.junit.jupiter.api.Assertions.*;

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

        String token = new JwtService(SECRET).issue(user);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        new JwtFilter(new JwtService(SECRET)).doFilter(request, response,
                (req, res) -> continued.set(true));

        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertTrue(continued.get());
        assertNotNull(authentication);
        assertEquals(new AuthUser(userId, restaurantId), authentication.getPrincipal());
        assertTrue(authentication.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_RESTAURANT_OWNER")));
    }

    @Test
    void invalidBearerTokenDoesNotAuthenticateRequest() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer not-a-valid-jwt");
        MockHttpServletResponse response = new MockHttpServletResponse();
        AtomicBoolean continued = new AtomicBoolean();

        new JwtFilter(new JwtService(SECRET)).doFilter(request, response,
                (req, res) -> continued.set(true));

        assertTrue(continued.get());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void requestWithoutBearerTokenRemainsUnauthenticated() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest();
        MockHttpServletResponse response = new MockHttpServletResponse();

        new JwtFilter(new JwtService(SECRET)).doFilter(request, response, (req, res) -> {});

        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }
}
