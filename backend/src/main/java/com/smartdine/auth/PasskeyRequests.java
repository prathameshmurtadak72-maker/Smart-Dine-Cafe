package com.smartdine.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import java.util.UUID;

record PasskeyRegistrationRequest(@NotBlank String email, @NotBlank String password) {}

record PasskeyRegistrationVerifyRequest(
        @NotNull UUID challengeId,
        @NotBlank String email,
        @NotBlank String password,
        @NotNull Map<String, Object> credential) {}

record PasskeyAssertionRequest(@NotBlank String email) {}

record PasskeyAssertionVerifyRequest(
        @NotNull UUID challengeId,
        @NotNull Map<String, Object> credential) {}
