package com.smartdine.auth;

import com.smartdine.users.*;
import com.smartdine.restaurants.*;
import com.smartdine.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@Service
public class AuthService {
    private final UserRepository users;
    private final RestaurantRepository restaurants;
    private final PasswordEncoder enc;
    private final JwtService jwt;

    public AuthService(UserRepository u, RestaurantRepository r, PasswordEncoder e, JwtService j) {
        users = u; restaurants = r; enc = e; jwt = j;
    }

    @Transactional
    public String register(RegisterRequest q) {
        var email = q.email().toLowerCase(Locale.ROOT);
        if (users.existsByEmail(email)) throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");
        var r = new Restaurant();
        r.setName(q.restaurantName().trim());
        r.setSlug(r.getName().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-") + "-" + r.getId().toString().substring(0, 8));
        restaurants.save(r);
        var u = new User();
        u.setEmail(email); u.setPasswordHash(enc.encode(q.password())); u.setRole(Role.RESTAURANT_OWNER);
        u.setRestaurantId(r.getId()); u.setActive(true);
        users.save(u);
        return jwt.issue(u);
    }

    public String login(LoginRequest q) {
        return users.findByEmail(q.email().toLowerCase(Locale.ROOT))
                .filter(User::isActive)
                .filter(u -> enc.matches(q.password(), u.getPasswordHash()))
                .map(jwt::issue)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));
    }
}
