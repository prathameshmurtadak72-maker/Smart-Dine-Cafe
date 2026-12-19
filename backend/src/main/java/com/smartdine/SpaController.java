package com.smartdine;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {
    @GetMapping({"/login", "/register", "/owner", "/menu", "/kitchen"})
    public String forwardToIndex() {
        return "forward:/index.html";
    }
}