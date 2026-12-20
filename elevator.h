#include <pthread.h>
#include <stdio.h>

/* Change these experiment settings to try different scenarios. Parameters can
     also be passed in using gcc flags, e.g. -DELEVATORS=5 */

#ifndef MAX_CAPACITY
#define MAX_CAPACITY 3
#endif

#ifndef ELEVATORS
#define ELEVATORS 3
#endif

#ifndef FLOORS
#define FLOORS 28
#endif

#ifndef PASSENGERS
#define PASSENGERS 5
#endif

#ifndef TRIPS_PER_PASSENGER
#define TRIPS_PER_PASSENGER 3
#endif



#ifndef DELAY
#define DELAY 50000
#endif


void initializer(void);


void psn_operator(int passenger, int from_floor, int to_floor,
                       void (*enter)(int, int), void(*exit)(int, int));



void elev_operator(int elevator, int at_floor,
            void(*move_direction)(int, int), void(*open_door)(int), void(*close_door)(int));
