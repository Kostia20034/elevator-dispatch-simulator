#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>
#include <fcntl.h>
#include <stdarg.h>
#include <time.h>
#include <sys/time.h>
#include <pthread.h>
#include <sched.h>
#include "dispatch.h"

#include <stdint.h>
#include <string.h>

static int recording;
static unsigned seed;
static _Thread_local unsigned rng;

// Independent streams keep each passenger's route stable across thread schedules.
static int random_floor(int limit)
{
    unsigned x = (rng += 0x9e3779b9u);
    // Mix adjacent thread seeds before mapping to a floor (MurmurHash3 fmix32).
    x = (x ^ (x >> 16)) * 0x85ebca6bu;
    x = (x ^ (x >> 13)) * 0xc2b2ae35u;
    return (x ^ (x >> 16)) % limit;
}

// Called under state_lock. Output is captured only by the benchmark runner.
static void trace(const char *event, int id, int floor, int detail)
{
    if (!recording) return;
    struct timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    printf("%lld %s %d %d %d\n", (long long)now.tv_sec * 1000000 +
           now.tv_nsec / 1000, event, id, floor, detail);
}


void elevator_check(int elevator);
static void elevator_move_direction_check(int elevator, int direction);
static void elevator_open_door_check(int elevator);
static void passenger_enter_check(int passenger, int elevator);
static void passenger_exit_check(int passenger, int elevator);

static void log_msg(const char * msg, ...);


void elevator_move_direction(int elevator, int direction);
void elevator_open_door(int elevator);
void elevator_close_door(int elevator);
void passenger_enter(int passenger, int elevator);
void passenger_exit(int passenger, int elevator);

void * start_passenger(void *arg);
void * start_elevator(void *arg);


// track thread ids: id -> tid
static pthread_t elev[ELEVATORS];
static pthread_t psn[PASSENGERS];

static int logfd = -1;

static pthread_barrier_t threads_ready;
pthread_mutex_t state_lock;


# define S_LOGBUF 1024


static void
log_msg(const char * msg, ...)
{
    char buffer[S_LOGBUF];
    va_list args;
    va_start(args, msg);
    int nbytes = vsnprintf(buffer, S_LOGBUF, msg, args);
    va_end(args);

    if (nbytes < 0 || nbytes >= S_LOGBUF) { // this should not happen
        write(STDERR_FILENO, "LOG MSG TOO BIG\n", 16);
        exit(1);
    }

    write(logfd, buffer, nbytes);
}


typedef enum { ELE, PASS } t_type;

// internal struct for "enforcement system"

static struct Elevator
{
    int floor;
    int open;
    int passengers;
    int trips;
} elevators[ELEVATORS];

__thread enum { PASSENGER=1, ELEVATOR=2 } type;
__thread int id;

// state_lock must be held when calling




static int
is_correct_thread(int id, t_type type)
{
    if (id < 0)
        return 0;

    pthread_t self = pthread_self();
    if (type == ELE) {
        if (id >= ELEVATORS)
            return 0;
        return self == elev[id];
    } else {
        if (id >= PASSENGERS)
            return 0;
        return self == psn[id];
    }
}


static char LME[] = "Moving elevator %d %s from %d\n";
static char EEDO[] = "VIOLATION: attempted to move elevator %d with door open.\n";
static char EEMO[] = "VIOLATION: attempted to move elevator %d outside of building!\n";
static char EENM[] = "VIOLATION: attempted to move elevator %d but direction is zero!\n";
static char EWMW[] = "VIOLATION: attempted to move elevator %d with wrong thread.\n";
static char EWME[] = "VIOLATION: attempted to move elevator %d more than one flight.\n";


static void
elevator_move_direction_check(int elevator, int direction)
{
    if (!is_correct_thread(elevator, ELE)) {
        log_msg(EWMW, elevator);
        exit(1);
    }
    if (direction == 0) {
        log_msg(EENM, elevator);
        exit(1);
    }
    if (direction > 1 || direction < -1) {
        log_msg(EWME, elevator);
        exit(1);
    }
    if(elevators[elevator].open) {
        log_msg(EEDO, elevator);
        exit(1);
    }
    int floor = elevators[elevator].floor;
    if (floor == 0 && direction < 0) {
        log_msg(EEMO, elevator);
        exit(1);
    }
    if (floor == FLOORS - 1 && direction > 0) {
        log_msg(EEMO, elevator);
        exit(1);
    }
}

void
elevator_move_direction(int elevator, int direction)
{
    pthread_mutex_lock(&state_lock);

    int floor = elevators[elevator].floor;
    if (direction > 0)
        log_msg(LME, elevator, "UP", floor);
    else
        log_msg(LME, elevator, "DOWN", floor);
    elevator_move_direction_check(elevator, direction);

    elevators[elevator].floor += direction;
    trace("move", elevator, elevators[elevator].floor, direction);

    pthread_mutex_unlock(&state_lock);
    usleep(DELAY);
}


static char LOD[] = "Opening elevator %d at floor %d\n";
static char EOOD[] = "VIOLATION: attempted to open elevator %d door when already open.\n";
static char EWTO[] = "VIOLATION: attempted to open elevator %d with wrong thread.\n";


static void
elevator_open_door_check(int elevator)
{
    if (!is_correct_thread(elevator, ELE)) {
        log_msg(EWTO, elevator);
        exit(1);
    }

    if(elevators[elevator].open) {
        log_msg(EOOD, elevator);
        exit(1);
    }
}

void
elevator_open_door(int elevator)
{
    sched_yield();
    pthread_mutex_lock(&state_lock);

    log_msg(LOD, elevator, elevators[elevator].floor);
    elevator_open_door_check(elevator);

    elevators[elevator].open = 1;
    trace("open", elevator, elevators[elevator].floor, 0);

    pthread_mutex_unlock(&state_lock);
    usleep(10*DELAY);
}


static char LCED[] = "Closing elevator %d at floor %d\n";
static char ECED[] = "VIOLATION: attempted to close elevator %d door when already closed.\n";
static char EWTD[] = "VIOLATION: attempted to close elevator %d with wrong thread.\n";


static void
elevator_close_door_check(int elevator)
{
    if (!is_correct_thread(elevator, ELE)) {
        log_msg(EWTD, elevator);
        exit(1);
    }

    if(!elevators[elevator].open) {
        log_msg(ECED, elevator);
        exit(1);
    }
}


void
elevator_close_door(int elevator)
{
    pthread_mutex_lock(&state_lock);

    log_msg(LCED, elevator, elevators[elevator].floor);
    elevator_close_door_check(elevator);

    elevators[elevator].open = 0;
    trace("close", elevator, elevators[elevator].floor, 0);

    pthread_mutex_unlock(&state_lock);
    usleep(10*DELAY);
    sched_yield();
}


void *
start_elevator(void * arg)
{
    long elevator = (intptr_t)arg;

    id = elevator;
    type = ELEVATOR;

    pthread_mutex_lock(&state_lock);

    struct Elevator * e = &elevators[elevator];
    e->passengers = 0;
    e->trips = 0;
    rng = seed + PASSENGERS + elevator;
    e->floor = random_floor(FLOORS);
    register_floor(elevator, e->floor);
    trace("start", elevator, e->floor, 0);

    log_msg("Starting elevator -- id: %lu, tid: 0x%lx\n", elevator, elev[elevator]);

    pthread_mutex_unlock(&state_lock);

    pthread_barrier_wait(&threads_ready); // the simulation begins after this

    while(wait_for_request(elevator)) {
        elev_operator(elevator, e->floor, elevator_move_direction,
                                        elevator_open_door, elevator_close_door);
        sched_yield();
    }
    return NULL;
}

/* This is an internal struct used by the enforcement system
     - there is no access to this from dispatch.c. */


static struct Passenger {
    int id;
    int from_floor;
    int to_floor;
    int in_elevator;
    int at_floor;
    enum {WAITING, ENTERED, EXITED} state;
} passengers[PASSENGERS];


static char EPERT[] = "VIOLATION: passenger enter for %d attempted on wrong thread!\n";
static char EPRF[] = "VIOLATION: let passenger %d on on wrong floor %d!=%d.\n";
static char EPCD[] = "VIOLATION: passenger %d walked into a closed door entering elevator %d.\n";
static char EPFE[] = "VIOLATION: passenger %d attempted to board full elevator %d.\n";
static char EPNW[] = "VIOLATION: passenger %d told to board elevator %d, was not waiting.\n";


static void
passenger_enter_check(int passenger, int elevator)
{
    if (!is_correct_thread(passenger, PASS)) {
        log_msg(EPERT, passenger);
        exit(1);
    }
    if(passengers[passenger].from_floor != elevators[elevator].floor) {
        log_msg(EPRF, passengers[passenger].id,
                        passengers[passenger].from_floor, elevators[elevator].floor);
        exit(1);
    }

    if(!elevators[elevator].open) {
        log_msg(EPCD, passengers[passenger].id, elevator);
        exit(1);
    }

    if(elevators[elevator].passengers == MAX_CAPACITY) {
        log_msg(EPFE, passengers[passenger].id, elevator);
        exit(1);
    }
    if(passengers[passenger].state != WAITING) {
        log_msg(EPNW, passengers[passenger].id, elevator);
        exit(1);
    }
}


static char LPOE[] = "Passenger %d got on elevator %d at %d, requested %d\n";


void
passenger_enter(int passenger, int elevator)
{
    sched_yield();
    pthread_mutex_lock(&state_lock);

    passenger_enter_check(passenger,elevator);

    log_msg(LPOE, passengers[passenger].id, elevator,
                passengers[passenger].from_floor, elevators[elevator].floor);

    elevators[elevator].passengers++;
    passengers[passenger].in_elevator = elevator;
    passengers[passenger].state = ENTERED;
    trace("board", passenger, elevators[elevator].floor, elevator);

    pthread_mutex_unlock(&state_lock);
    usleep(DELAY);
}


static char EPEWT[] = "VIOLATION: passenger exit for %d attempted on wrong thread!\n";
static char EPWE[] = "VIOLATION: passenger %d told to get off elevator %d, was in elevator %d.\n";
static char EPWF[] = "VIOLATION: let passenger %d off on wrong floor %d!=%d.\n";
static char EPCE[] = "VIOLATION: passenger %d walked into a closed door leaving elevator %d.\n";


static void
passenger_exit_check(int passenger, int elevator)
{
    if (!is_correct_thread(passenger, PASS)) {
        log_msg(EPEWT, passenger);
        exit(1);
    }
    if(passengers[passenger].in_elevator != elevator) {
        log_msg(EPWE, passengers[passenger].id, elevator,
                                    passengers[passenger].in_elevator);
        exit(1);
    }

    if(passengers[passenger].to_floor != elevators[elevator].floor) {
        log_msg(EPWF, passengers[passenger].id,
                        passengers[passenger].to_floor, elevators[elevator].floor);
        exit(1);
    }
    if(!elevators[elevator].open) {
        log_msg(EPCE, passengers[passenger].id, elevator);
        exit(1);
    }
    if(passengers[passenger].state != ENTERED) {
        log_msg(EPNW, passengers[passenger].id, elevator);
        exit(1);
    }
}


static char LPEE[] = "Passenger %d got off elevator %d at %d, requested %d\n";


void
passenger_exit(int passenger, int elevator)
{
    sched_yield();
    pthread_mutex_lock(&state_lock);

    passenger_exit_check(passenger,elevator);

    log_msg(LPEE, passengers[passenger].id, elevator,
                passengers[passenger].to_floor, elevators[elevator].floor);

    elevators[elevator].passengers--;
    elevators[elevator].trips++;
    passengers[passenger].in_elevator = -1;
    passengers[passenger].at_floor = elevators[elevator].floor;
    passengers[passenger].state = EXITED;
    trace("exit", passenger, elevators[elevator].floor, elevator);

    pthread_mutex_unlock(&state_lock);
    usleep(DELAY);
}


static char EPWD[] = "VIOLATION: Passenger %d wanted to get to floor %d but ended up on floor %d\n";
static char LPTD[] = "Passenger %lu trip duration %d ms, %d slots\n";


void *
start_passenger(void * arg)
{
    long passenger = (intptr_t)arg;
    id = passenger;
    type = PASSENGER;

    struct Passenger * p = &passengers[passenger];

    pthread_mutex_lock(&state_lock);

    rng = seed + passenger;
    p->from_floor = random_floor(FLOORS);
    p->at_floor = p->from_floor;
    p->in_elevator = -1;
    p->id = passenger;
    int trips = TRIPS_PER_PASSENGER;

    log_msg("Starting passenger -- id: %lu, tid: 0x%lx\n", passenger, psn[passenger]);

    pthread_mutex_unlock(&state_lock);

    pthread_barrier_wait(&threads_ready); // the simulation begins after this

    while(trips-- > 0) {
        pthread_mutex_lock(&state_lock);

        // make sure a passenger does not request the floor it's on
        int dest = random_floor(FLOORS - 1);
        if (dest == p->from_floor)
            dest = FLOORS - 1;
        p->to_floor = dest;

        passengers[passenger].state = WAITING;
        trace("request", passenger, p->from_floor, dest);
        pthread_mutex_unlock(&state_lock);

        log_msg("Passenger %lu requesting transit %d->%d\n",
                        passenger, p->from_floor, p->to_floor);

        struct timeval before;
        gettimeofday(&before, 0);

        psn_operator(passenger, p->from_floor, p->to_floor,
                                    passenger_enter, passenger_exit);

        struct timeval after;
        gettimeofday(&after,0);

        pthread_mutex_lock(&state_lock);
        trace("done", passenger, p->at_floor, 0);
        if (p->at_floor != p->to_floor){
            log_msg(EPWD, p->id, p->to_floor, p->at_floor);
            exit(1);
        }
        int ms = (after.tv_sec - before.tv_sec)*1000\
                        + (after.tv_usec - before.tv_usec)/1000;
        log_msg(LPTD, passenger, ms, ms*1000/DELAY);
        p->from_floor = p->to_floor;
        pthread_mutex_unlock(&state_lock);

        sched_yield();
    }
    return NULL;
}


static char LAD[] = "All %d passengers finished their %d trips each.\n";
static char TTE[] = "Total time elapsed: %d ms, %d slots\n";


int
main(int argc, char ** argv)
{
    recording = argc == 3;
    if (argc != 1 && (!recording || (strcmp(argv[1], "first") && strcmp(argv[1], "nearest"))))
        return EXIT_FAILURE;
    seed = recording ? (unsigned)strtoul(argv[2], NULL, 10) : (unsigned)time(NULL);
    configure_dispatch(recording && !strcmp(argv[1], "nearest"));
    logfd = open("elevator.log", O_WRONLY | O_TRUNC | O_CREAT, 0644);
    if (logfd < 0) return EXIT_FAILURE;

    struct timeval before;
    gettimeofday(&before, 0);

    pthread_mutex_init(&state_lock, 0);
    pthread_barrier_init(&threads_ready, 0, PASSENGERS+ELEVATORS+1);

    initializer();

    // initialize threads
    for (int i = 0; i < PASSENGERS; i++)
        if (pthread_create(&psn[i], NULL, start_passenger, (void*)(intptr_t)i)) return EXIT_FAILURE;

    for (int i = 0; i < ELEVATORS; i++)
        if (pthread_create(&elev[i], NULL, start_elevator, (void*)(intptr_t)i)) return EXIT_FAILURE;

    pthread_barrier_wait(&threads_ready);

    // wait for passengers to terminate
    for (int i = 0; i < PASSENGERS; i++)
        pthread_join(psn[i], NULL);

    stop_dispatch();

    // finalize simulation end
    for (int i = 0; i < ELEVATORS; i++)
        pthread_join(elev[i], NULL);

    struct timeval after;
    gettimeofday(&after,0);

    log_msg(LAD, PASSENGERS,TRIPS_PER_PASSENGER);
    int ms = (after.tv_sec-before.tv_sec)*1000+(after.tv_usec-before.tv_usec)/1000;
    log_msg(TTE, ms, ms*1000/DELAY);

    close(logfd);
    return EXIT_SUCCESS;
}


