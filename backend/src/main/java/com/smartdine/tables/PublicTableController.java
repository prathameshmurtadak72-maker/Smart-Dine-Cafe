package com.smartdine.tables;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1/public/tables")
public class PublicTableController {

    private final DiningTableRepository repo;

    public PublicTableController(DiningTableRepository repo) {
        this.repo = repo;
    }

    @GetMapping("/{qrToken}")
    public PublicTableDetails getPublicTable(
            @PathVariable String qrToken) {

        var table = repo.findByQrToken(qrToken)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Table not found"));

        return new PublicTableDetails(
                table.getId(),
                table.getLabel(),
                table.getSeats()
        );
    }

    public record PublicTableDetails(
            java.util.UUID id,
            String label,
            int seats
    ) {}
}