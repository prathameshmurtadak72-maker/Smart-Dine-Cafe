package com.smartdine.auth;
import jakarta.validation.Valid; import org.springframework.web.bind.annotation.*; import java.util.Map;
@RestController @RequestMapping("/api/v1/auth")
public class AuthController {
 private final AuthService service; public AuthController(AuthService s){service=s;}
 @PostMapping("/register") Map<String,String> register(@Valid @RequestBody RegisterRequest q){ return Map.of("accessToken",service.register(q)); }
 @PostMapping("/login") Map<String,String> login(@Valid @RequestBody LoginRequest q){ return Map.of("accessToken",service.login(q)); }
}
