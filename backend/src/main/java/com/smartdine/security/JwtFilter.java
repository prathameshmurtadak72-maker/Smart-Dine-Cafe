package com.smartdine.security;

import com.smartdine.users.User;
import com.smartdine.users.UserRepository;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class JwtFilter extends OncePerRequestFilter {
    private final JwtService jwt;
    private final UserRepository users;

    public JwtFilter(JwtService jwt, UserRepository users) { this.jwt = jwt; this.users = users; }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                    FilterChain chain) throws ServletException, IOException {
        String header = req.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            try {
                var claims = jwt.parse(header.substring(7));
                UUID userId = UUID.fromString(claims.getSubject());
                String role = claims.get("role", String.class);
                String restaurantClaim = claims.get("restaurantId", String.class);
                UUID restaurantId = restaurantClaim == null ? null : UUID.fromString(restaurantClaim);
                Integer tokenVersionClaim = claims.get("tokenVersion", Integer.class);
                int tokenVersion = tokenVersionClaim == null ? 0 : tokenVersionClaim;
                User persistedUser = users.findById(userId).orElseThrow();
                if (!persistedUser.isActive() || role == null || persistedUser.getRole() == null
                        || !persistedUser.getRole().name().equals(role)
                        || !java.util.Objects.equals(persistedUser.getRestaurantId(), restaurantId)
                        || persistedUser.getTokenVersion() != tokenVersion) {
                    throw new IllegalArgumentException("JWT identity no longer matches the active user account");
                }
                var principal = new AuthUser(userId, restaurantId);
                SecurityContextHolder.getContext().setAuthentication(
                        new UsernamePasswordAuthenticationToken(principal, null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
            } catch (RuntimeException ex) {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(req, res);
    }
}
