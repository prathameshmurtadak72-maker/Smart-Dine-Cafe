package com.smartdine.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HexFormat;
import org.springframework.web.filter.OncePerRequestFilter;

public class PublicApiRateLimitFilter extends OncePerRequestFilter {
    private static final String PUBLIC_PREFIX = "/api/v1/public/";
    private final PublicApiRateLimitService limiter;
    private final boolean enabled;
    private final int orderLimit;
    private final int readLimit;
    private final long windowSeconds;
    private final boolean trustForwardedFor;

    public PublicApiRateLimitFilter(PublicApiRateLimitService limiter, boolean enabled,
                                    int orderLimit, int readLimit, long windowSeconds,
                                    boolean trustForwardedFor) {
        this.limiter = limiter;
        this.enabled = enabled;
        this.orderLimit = Math.max(1, orderLimit);
        this.readLimit = Math.max(1, readLimit);
        this.windowSeconds = Math.max(1, windowSeconds);
        this.trustForwardedFor = trustForwardedFor;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !enabled || !request.getRequestURI().startsWith(PUBLIC_PREFIX)
                || "OPTIONS".equalsIgnoreCase(request.getMethod());
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        boolean orderCreation = "POST".equalsIgnoreCase(request.getMethod())
                && "/api/v1/public/orders".equals(request.getRequestURI());
        String bucket = orderCreation ? "order-create" : "public-read";
        int limit = orderCreation ? orderLimit : readLimit;
        String key = "smartdine:rate-limit:v1:" + bucket + ":" + sha256(clientAddress(request));

        try {
            long count = limiter.increment(key, Duration.ofSeconds(windowSeconds));
            if (count > limit) {
                response.setStatus(429);
                response.setHeader("Retry-After", Long.toString(windowSeconds));
                response.setHeader("Cache-Control", "no-store");
                response.setContentType("application/json");
                response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                response.getWriter().write("{\"error\":\"rate_limit_exceeded\","
                        + "\"message\":\"Too many requests. Please try again later.\"}");
                return;
            }
            chain.doFilter(request, response);
        } catch (RuntimeException ex) {
            response.setStatus(HttpServletResponse.SC_SERVICE_UNAVAILABLE);
            response.setHeader("Cache-Control", "no-store");
            response.setContentType("application/json");
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write("{\"error\":\"public_api_temporarily_unavailable\","
                    + "\"message\":\"Public ordering is temporarily unavailable. Please retry shortly.\"}");
        }
    }

    private String clientAddress(HttpServletRequest request) {
        if (trustForwardedFor) {
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                String first = forwarded.split(",", 2)[0].trim();
                if (!first.isBlank() && first.length() <= 128) return first;
            }
        }
        String remote = request.getRemoteAddr();
        return remote == null || remote.isBlank() ? "unknown" : remote;
    }

    private String sha256(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is unavailable.", ex);
        }
    }
}
