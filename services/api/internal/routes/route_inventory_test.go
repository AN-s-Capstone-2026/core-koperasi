package routes

import (
	"fmt"
	"os"
	"sort"
	"testing"
)

// TestRouteInventoryIsStable adalah uji cepat untuk inventaris route: ia
// mencetak jumlah operasi dan memastikan tidak ada duplikat. Nilainya dipakai
// sebagai dasar AC7 (openapi.yaml harus memuat seluruh operasi ini).
func TestRouteInventoryIsStable(t *testing.T) {
	inventory := RouteInventory()
	if len(inventory) == 0 {
		t.Fatal("inventaris route kosong")
	}

	seen := make(map[RouteEntry]bool, len(inventory))
	duplicates := make([]RouteEntry, 0)
	for _, entry := range inventory {
		if seen[entry] {
			duplicates = append(duplicates, entry)
		}
		seen[entry] = true
	}
	sort.Slice(duplicates, func(i, j int) bool {
		if duplicates[i].Path != duplicates[j].Path {
			return duplicates[i].Path < duplicates[j].Path
		}
		return duplicates[i].Method < duplicates[j].Method
	})
	for _, duplicate := range duplicates {
		t.Errorf("operasi terdaftar dua kali: %s %s", duplicate.Method, duplicate.Path)
	}

	if os.Getenv("ROUTE_INVENTORY_DUMP") != "" {
		for _, entry := range inventory {
			fmt.Fprintf(os.Stderr, "%s %s\n", entry.Method, entry.Path)
		}
	}
	t.Logf("inventaris: %d operasi", len(inventory))
}
