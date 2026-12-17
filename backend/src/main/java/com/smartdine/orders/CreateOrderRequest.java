package com.smartdine.orders;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.UUID;

public record CreateOrderRequest(
    @NotBlank @Size(max = 128) String qrToken,
    @NotEmpty @Size(max = 50) @Valid List<OrderLineRequest> items,
    @Size(max = 500) String customerNote,
    @NotBlank @Size(max = 100) String customerName,
    @NotBlank @Size(max = 20)
    @Pattern(regexp = "^[0-9+() -]{7,20}$", message = "Invalid customer phone")
    String customerPhone,
    UUID customerKey,
    @jakarta.validation.constraints.Pattern(regexp = "^(CASH|ONLINE)$") String paymentMethod
) {
    public CreateOrderRequest {
        if (paymentMethod == null || paymentMethod.isBlank()) paymentMethod = "CASH";
    }
    public record OrderLineRequest(
        @NotNull UUID menuItemId,
        @NotNull @Positive @Max(100) Integer quantity
    ) {}
}