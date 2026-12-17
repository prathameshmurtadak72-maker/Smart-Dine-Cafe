package com.smartdine.users;
import jakarta.persistence.*; import lombok.*; import java.util.UUID;
@Entity @Table(name="users") @Getter @Setter
public class User { @Id private UUID id=UUID.randomUUID(); @Column(name="restaurant_id") private UUID restaurantId;
 private String email; @Column(name="password_hash") private String passwordHash; @Enumerated(EnumType.STRING) private Role role; }
