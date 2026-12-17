package com.smartdine.orders;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record UpdatePaymentStatusRequest(
        @NotBlank @Pattern(regexp = "^PAID$") String status) {
}
