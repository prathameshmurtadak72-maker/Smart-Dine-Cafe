package com.smartdine.tables;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Entity
@Table(name = "dining_tables")
@Getter
@Setter
public class DiningTable {

    @Id
    private UUID id = UUID.randomUUID();

    @Column(name = "restaurant_id")
    private UUID restaurantId;

    private String label;

    private int seats;

    @Column(name = "qr_token")
    private String qrToken = generateQrToken();

    public void regenerateQrToken() {
        this.qrToken = generateQrToken();
    }

    private String generateQrToken() {
        return UUID.randomUUID().toString().replace("-", "");
    }
}
