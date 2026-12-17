package com.smartdine.menu;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.util.UUID;

public record MenuItemRequest(
    @NotNull
    UUID categoryId,

    @NotBlank
    @Size(max = 150)
    String name,

    @Size(max = 1000)
    String description,

    @NotNull
    @DecimalMin("0.00")
    @Digits(integer = 8, fraction = 2)
    BigDecimal price,

    @Size(max = 1000)
    String imageUrl,

    Boolean veg,

    Boolean available,

    @Min(0)
    int displayOrder
) {}
