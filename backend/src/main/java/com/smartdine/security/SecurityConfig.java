package com.smartdine.security;

import com.smartdine.users.UserRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {
    @Bean
    PasswordEncoder encoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    PublicApiRateLimitService publicApiRateLimitService(ObjectProvider<StringRedisTemplate> redisProvider) {
        return new PublicApiRateLimitService(redisProvider.getIfAvailable());
    }

    @Bean
    PublicApiRateLimitFilter publicApiRateLimitFilter(
            PublicApiRateLimitService limiter,
            @Value("${app.rate-limit.enabled:false}") boolean enabled,
            @Value("${app.rate-limit.order-limit:10}") int orderLimit,
            @Value("${app.rate-limit.read-limit:60}") int readLimit,
            @Value("${app.rate-limit.window-seconds:60}") long windowSeconds,
            @Value("${app.rate-limit.trust-forwarded-for:false}") boolean trustForwardedFor) {
        return new PublicApiRateLimitFilter(
                limiter, enabled, orderLimit, readLimit, windowSeconds, trustForwardedFor);
    }

    @Bean
    SecurityFilterChain chain(HttpSecurity http, JwtService jwt, UserRepository users,
                              PublicApiRateLimitFilter rateLimitFilter) throws Exception {
        return http.csrf(c -> c.disable())
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(e -> e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .authorizeHttpRequests(a -> a
                        .requestMatchers("/", "/index.html", "/assets/**", "/favicon.ico",
                                "/login", "/register", "/owner", "/menu", "/kitchen", "/staff", "/staff-portal", "/change-password",
                                "/api/v1/auth/**", "/error").permitAll()
                        .requestMatchers("/api/v1/public/**").permitAll()
                        .requestMatchers("/api/v1/owner/**").hasRole("RESTAURANT_OWNER")
                        .requestMatchers("/api/v1/kitchen/**").hasAnyRole("RESTAURANT_OWNER", "KITCHEN")
                        .requestMatchers("/api/v1/staff/**").hasAnyRole("MANAGER", "WAITER", "CASHIER")
                        .anyRequest().authenticated())
                .addFilterBefore(new JwtFilter(jwt, users), UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(rateLimitFilter, JwtFilter.class)
                .build();
    }
}
