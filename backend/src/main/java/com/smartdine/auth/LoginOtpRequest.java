package com.smartdine.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record LoginOtpRequest(@NotBlank @Email String email, @NotBlank String password) {}
