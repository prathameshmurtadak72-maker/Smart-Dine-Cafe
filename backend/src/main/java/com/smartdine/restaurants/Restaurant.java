package com.smartdine.restaurants;
import jakarta.persistence.*; import lombok.*; import java.util.UUID;
@Entity @Table(name="restaurants") @Getter @Setter
public class Restaurant { @Id private UUID id=UUID.randomUUID(); private String name; private String slug; private boolean active=true; }
