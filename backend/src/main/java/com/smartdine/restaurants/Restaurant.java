package com.smartdine.restaurants;
import jakarta.persistence.*; import lombok.*; import java.math.BigDecimal; import java.util.UUID;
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

    @Column(name = "tax_enabled", nullable = false)
    private boolean taxEnabled = false;

    @Column(name = "tax_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal taxRate = BigDecimal.ZERO;

    @Column(name = "upi_id", length = 120)
    private String upiId;

    @Column(name = "upi_payee_name", length = 100)
    private String upiPayeeName;
}