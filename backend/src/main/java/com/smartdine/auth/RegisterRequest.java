package com.smartdine.auth;
import jakarta.validation.constraints.*;
public record RegisterRequest(@NotBlank @Size(max=120) String restaurantName,@NotBlank @Email @Size(max=160) String email,@Size(min=8,max=72) @NotNull String password) {}
