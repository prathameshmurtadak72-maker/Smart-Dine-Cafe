package com.smartdine.menu;

import jakarta.validation.constraints.*;

public record CategoryRequest(
    @NotBlank
    @Size(max = 100)
    String name,

    @Size(max = 500)
    String description,

    @Size(max = 1000)
    String imageUrl,

    @Min(0)
    int displayOrder,

    Boolean active
) {}
