package com.smartdine.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;

public record VerifyLoginOtpRequest(
        UUID challengeId,
        @NotBlank @Pattern(regexp = "^[0-9]{6}$") String code) {}
