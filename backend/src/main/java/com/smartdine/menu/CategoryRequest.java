package com.smartdine.menu;

import jakarta.validation.constraints.*;

public record CategoryRequest(
    @NotBlank
    @Size(max = 100)
    String name,

    @Size(max = 500)
    String description,

    @Min(0)
    int displayOrder,

    Boolean active
) {}
