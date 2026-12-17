package com.smartdine.security;
import jakarta.servlet.*; import jakarta.servlet.http.*; import java.io.IOException; import java.util.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
public class JwtFilter extends OncePerRequestFilter {
 private final JwtService jwt; public JwtFilter(JwtService j){jwt=j;}
 protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain) throws ServletException,IOException {
  String h=req.getHeader("Authorization");
  if(h!=null&&h.startsWith("Bearer ")) try {
   var c=jwt.parse(h.substring(7)); var r=c.get("restaurantId",String.class);
   var user=new AuthUser(UUID.fromString(c.getSubject()), r==null?null:UUID.fromString(r));
   SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user,null,
     List.of(new SimpleGrantedAuthority("ROLE_"+c.get("role",String.class)))));
  } catch(RuntimeException e){ SecurityContextHolder.clearContext(); }
  chain.doFilter(req,res);
 }
}
