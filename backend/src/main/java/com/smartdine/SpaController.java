package com.smartdine;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {
    @GetMapping({"/login", "/register", "/owner", "/menu", "/kitchen", "/staff", "/staff-portal", "/change-password"})
    public String forwardToIndex() {
        return "forward:/index.html";
    }
}