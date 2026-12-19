package com.smartdine.auth;

import com.smartdine.restaurants.Restaurant;
import com.smartdine.restaurants.RestaurantRepository;
import com.smartdine.security.JwtService;
import com.smartdine.users.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuthServiceTest {

    private UserRepository users;
    private RestaurantRepository restaurants;
    private PasswordEncoder encoder;
    private JwtService jwt;
    private AuthService service;

    @BeforeEach
    void setUp() {
        users = mock(UserRepository.class);
        restaurants = mock(RestaurantRepository.class);
        encoder = mock(PasswordEncoder.class);
        jwt = new JwtService("test-secret-key-for-smart-dine-auth-tests-32-bytes-minimum");
        service = new AuthService(users, restaurants, encoder, jwt);
    }

    @Test
    void registrationNormalizesEmailAndCreatesOwnerAndRestaurant() {
        when(users.existsByEmail("owner@example.com")).thenReturn(false);
        when(encoder.encode("password123")).thenReturn("hashed-password");

        String token = service.register(new RegisterRequest("  My Cafe  ", "OWNER@Example.com", "password123"));

        assertNotNull(token);
        var claims = jwt.parse(token);
        assertEquals(Role.RESTAURANT_OWNER.name(), claims.get("role", String.class));
        assertNotNull(claims.get("restaurantId", String.class));

        var restaurantCaptor = org.mockito.ArgumentCaptor.forClass(Restaurant.class);
        verify(restaurants).save(restaurantCaptor.capture());
        assertEquals("My Cafe", restaurantCaptor.getValue().getName());

        var userCaptor = org.mockito.ArgumentCaptor.forClass(User.class);
        verify(users).save(userCaptor.capture());
        assertEquals("owner@example.com", userCaptor.getValue().getEmail());
        assertEquals("hashed-password", userCaptor.getValue().getPasswordHash());
        assertEquals(Role.RESTAURANT_OWNER, userCaptor.getValue().getRole());
        assertEquals(restaurantCaptor.getValue().getId(), userCaptor.getValue().getRestaurantId());
    }

    @Test
    void registrationRejectsAlreadyRegisteredEmail() {
        when(users.existsByEmail("owner@example.com")).thenReturn(true);

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.register(new RegisterRequest("Cafe", "OWNER@example.com", "password123")));

        assertEquals(HttpStatus.CONFLICT, exception.getStatusCode());
        verifyNoInteractions(restaurants);
        verify(users, never()).save(any(User.class));
    }

    @Test
    void loginAcceptsValidPasswordAndIssuesOwnerToken() {
        User user = new User();
        user.setEmail("owner@example.com");
        user.setPasswordHash("hashed-password");
        user.setRole(Role.RESTAURANT_OWNER);
        user.setActive(true);
        when(users.findByEmail("owner@example.com")).thenReturn(Optional.of(user));
        when(encoder.matches("password123", "hashed-password")).thenReturn(true);

        String token = service.login(new LoginRequest("OWNER@example.com", "password123"));

        assertEquals(user.getId().toString(), jwt.parse(token).getSubject());
        verify(encoder).matches("password123", "hashed-password");
    }

    @Test
    void loginRejectsUnknownEmailOrWrongPasswordWithSameError() {
        when(users.findByEmail("owner@example.com")).thenReturn(Optional.empty());

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.login(new LoginRequest("OWNER@example.com", "wrong-password")));

        assertEquals(HttpStatus.UNAUTHORIZED, exception.getStatusCode());
        assertEquals("Invalid email or password", exception.getReason());
    }

    @Test
    void loginRejectsInactiveAccountEvenWithCorrectPassword() {
        User user = new User();
        user.setEmail("staff@example.com");
        user.setPasswordHash("hashed-password");
        user.setRole(Role.KITCHEN);
        user.setActive(false);
        when(users.findByEmail("staff@example.com")).thenReturn(Optional.of(user));

        ResponseStatusException exception = assertThrows(ResponseStatusException.class,
                () -> service.login(new LoginRequest("staff@example.com", "password123")));

        assertEquals(HttpStatus.UNAUTHORIZED, exception.getStatusCode());
        verifyNoInteractions(encoder);
    }

    @Test
    void jwtRejectsTokenSignedWithDifferentSecret() {
        String token = new JwtService("another-secret-key-for-smart-dine-tests-32-bytes").issue(ownerUser());

        assertThrows(RuntimeException.class, () -> jwt.parse(token));
    }

    private User ownerUser() {
        User user = new User();
        user.setEmail("owner@example.com");
        user.setRole(Role.RESTAURANT_OWNER);
        return user;
    }
}
