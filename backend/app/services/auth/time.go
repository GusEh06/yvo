package auth

import (
	"sync"
	"time"
)

var (
	panamaOnce sync.Once
	panamaLoc  *time.Location
)

func zonaPanama() *time.Location {
	panamaOnce.Do(func() {
		loc, err := time.LoadLocation("America/Panama")
		if err != nil {
			loc = time.FixedZone("America/Panama", -5*60*60)
		}
		panamaLoc = loc
	})
	return panamaLoc
}

func formatoPanama(t time.Time) string {
	return t.In(zonaPanama()).Format("2006-01-02T15:04:05-07:00")
}
