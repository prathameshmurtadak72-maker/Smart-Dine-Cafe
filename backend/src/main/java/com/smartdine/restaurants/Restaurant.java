package com.smartdine.restaurants;
import jakarta.persistence.*; import lombok.*; import java.util.UUID;
@Entity
@Table(name = "restaurants")
@Getter
@Setter
public class Restaurant {
    @Id
    private UUID id = UUID.randomUUID();

    private String name;
    private String slug;
    private boolean active = true;

    @Column(name = "wifi_enabled", nullable = false)
    private boolean wifiEnabled = false;

    @Column(name = "wifi_ssid", length = 80)
    private String wifiSsid;

    @Column(name = "wifi_password", length = 128)
    private String wifiPassword;
}
