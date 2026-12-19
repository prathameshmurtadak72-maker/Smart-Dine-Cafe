package com.smartdine.security;
import org.springframework.context.annotation.*; import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.*;
@Configuration
public class SecurityConfig {
 @Bean PasswordEncoder encoder(){ return new BCryptPasswordEncoder(); }
 @Bean SecurityFilterChain chain(HttpSecurity http,JwtService jwt) throws Exception {
  return http.csrf(c->c.disable())
   .sessionManagement(s->s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
   .exceptionHandling(e->e.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
   .authorizeHttpRequests(a->a.requestMatchers("/", "/index.html", "/assets/**", "/favicon.ico", "/login", "/register", "/owner", "/menu", "/kitchen", "/api/v1/auth/**", "/error").permitAll()
    .requestMatchers("/api/v1/public/**").permitAll()
     .requestMatchers("/api/v1/owner/**").hasRole("RESTAURANT_OWNER").anyRequest().authenticated())
   .addFilterBefore(new JwtFilter(jwt),UsernamePasswordAuthenticationFilter.class).build();
 }
}
