package com.smartdine.security;
import com.smartdine.users.User; import io.jsonwebtoken.*; import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value; import org.springframework.stereotype.Service;
import javax.crypto.SecretKey; import java.nio.charset.StandardCharsets; import java.util.Date;
@Service
public class JwtService {
 private final SecretKey key;
 public JwtService(@Value("${app.jwt-secret}") String s){ key=Keys.hmacShaKeyFor(s.getBytes(StandardCharsets.UTF_8)); }
 public String issue(User u){ return Jwts.builder().subject(u.getId().toString()).claim("role",u.getRole().name())
   .claim("restaurantId",u.getRestaurantId()==null?null:u.getRestaurantId().toString())
   .claim("tokenVersion",u.getTokenVersion())
   .expiration(new Date(System.currentTimeMillis()+3_600_000)).signWith(key).compact(); }
 public Claims parse(String t){ return Jwts.parser().verifyWith(key).build().parseSignedClaims(t).getPayload(); }
}
