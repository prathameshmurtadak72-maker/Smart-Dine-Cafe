package com.smartdine.tables;
import jakarta.validation.constraints.*;
public record TableRequest(@NotBlank @Size(max=30) String label,@Min(1) @Max(50) int seats) {}
