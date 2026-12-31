package com.smartdine.auth;

import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final AuthService service;
    private final PasswordRecoveryService recovery;
    private final EmailLoginOtpService emailOtp;

    public AuthController(AuthService service, PasswordRecoveryService recovery, EmailLoginOtpService emailOtp) {
        this.service = service;
        this.recovery = recovery;
        this.emailOtp = emailOtp;
    }

    @PostMapping("/register")
    Map<String, String> register(@Valid @RequestBody RegisterRequest request) {
        return Map.of("accessToken", service.register(request));
    }

    @PostMapping("/login")
    Map<String, String> login(@Valid @RequestBody LoginRequest request) {
        return Map.of("accessToken", service.login(request));
    }

    @PostMapping("/login/request-otp")
    ResponseEntity<Map<String, Object>> requestLoginOtp(@Valid @RequestBody LoginOtpRequest request) {
        var challengeId = emailOtp.request(request.email(), request.password());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("challengeId", challengeId, "message", "Verification code sent to your email."));
    }

    @PostMapping("/login/verify-otp")
    ResponseEntity<Map<String, String>> verifyLoginOtp(@Valid @RequestBody VerifyLoginOtpRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("accessToken", emailOtp.verify(request.challengeId(), request.code())));
    }

    @PostMapping("/forgot-password")
    ResponseEntity<Map<String, String>> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {
        recovery.requestReset(request.email());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("message",
                        "If an eligible account exists, a password reset link will be sent."));
    }

    @PostMapping("/reset-password")
    ResponseEntity<Map<String, String>> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request) {
        recovery.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("message", "Password reset successful. Please sign in again."));
    }
}
