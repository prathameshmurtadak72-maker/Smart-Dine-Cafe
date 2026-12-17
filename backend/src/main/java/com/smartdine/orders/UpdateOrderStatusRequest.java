package com.smartdine.orders;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record UpdateOrderStatusRequest(

    @NotBlank
    @Pattern(
        regexp = "PLACED|ACCEPTED|PREPARING|READY|SERVED|CANCELLED",
        message = "Invalid order status"
    )
    String status

) {}
