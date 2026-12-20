#include "dispatch.h"
#include <stdlib.h>

// Each car serves one request until its passenger acknowledges completion.
typedef enum { IDLE, ASSIGNED, BOARDING, RIDING, ARRIVED, EMPTY, CLOSED } Phase;
typedef struct {
    Phase phase;
    int floor, pickup, destination;
    pthread_cond_t changed;
} Car;

static Car cars[ELEVATORS];
static pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t available = PTHREAD_COND_INITIALIZER;
static int use_nearest;
static int stopped;

int wait_for_request(int elevator)
{
    Car *car = &cars[elevator];
    pthread_mutex_lock(&mutex);
    while (!stopped && car->phase != ASSIGNED)
        pthread_cond_wait(&car->changed, &mutex);
    int running = !stopped;
    pthread_mutex_unlock(&mutex);
    return running;
}

void stop_dispatch(void)
{
    pthread_mutex_lock(&mutex);
    stopped = 1;
    for (int i = 0; i < ELEVATORS; ++i)
        pthread_cond_broadcast(&cars[i].changed);
    pthread_mutex_unlock(&mutex);
}

void initializer(void)
{
    for (int i = 0; i < ELEVATORS; ++i)
        pthread_cond_init(&cars[i].changed, NULL);
}

void configure_dispatch(int nearest)
{
    use_nearest = nearest;
}

// The driver registers all starting positions before releasing the barrier.
void register_floor(int elevator, int floor)
{
    cars[elevator].floor = floor;
}

static int choose_car(int pickup)
{
    int best = -1;
    for (int i = 0; i < ELEVATORS; ++i) {
        if (cars[i].phase != IDLE) continue;
        if (!use_nearest) return i;
        if (best < 0 || abs(cars[i].floor - pickup) < abs(cars[best].floor - pickup))
            best = i;
    }
    return best;
}

// Only the assigned passenger and the car wait on this condition.
static void advance(Car *car, Phase phase)
{
    car->phase = phase;
    pthread_cond_signal(&car->changed);
}

static void wait_for(Car *car, Phase phase)
{
    while (car->phase != phase)
        pthread_cond_wait(&car->changed, &mutex);
}

void psn_operator(int passenger, int from, int to,
                  void (*enter)(int, int), void (*leave)(int, int))
{
    pthread_mutex_lock(&mutex);
    int id;
    while ((id = choose_car(from)) < 0)
        pthread_cond_wait(&available, &mutex);

    Car *car = &cars[id];
    car->pickup = from;
    car->destination = to;
    advance(car, ASSIGNED);
    wait_for(car, BOARDING);
    pthread_mutex_unlock(&mutex);

    enter(passenger, id);
    pthread_mutex_lock(&mutex);
    advance(car, RIDING);
    wait_for(car, ARRIVED);
    pthread_mutex_unlock(&mutex);

    leave(passenger, id);
    pthread_mutex_lock(&mutex);
    advance(car, EMPTY);
    wait_for(car, CLOSED);
    car->phase = IDLE;
    pthread_cond_signal(&available);
    pthread_mutex_unlock(&mutex);
}

static void travel(int id, int from, int to, void (*move)(int, int))
{
    int step = from < to ? 1 : -1;
    for (; from != to; from += step) move(id, step);
}

void elev_operator(int id, int floor, void (*move)(int, int),
                   void (*open_door)(int), void (*close_door)(int))
{
    Car *car = &cars[id];
    pthread_mutex_lock(&mutex);
    if (car->phase != ASSIGNED) {
        pthread_mutex_unlock(&mutex);
        return;
    }
    int pickup = car->pickup, destination = car->destination;
    pthread_mutex_unlock(&mutex);

    travel(id, floor, pickup, move);
    open_door(id);
    pthread_mutex_lock(&mutex);
    advance(car, BOARDING);
    wait_for(car, RIDING);
    pthread_mutex_unlock(&mutex);
    close_door(id);

    travel(id, pickup, destination, move);
    open_door(id);
    pthread_mutex_lock(&mutex);
    advance(car, ARRIVED);
    wait_for(car, EMPTY);
    pthread_mutex_unlock(&mutex);
    close_door(id);

    pthread_mutex_lock(&mutex);
    car->floor = destination;
    advance(car, CLOSED);
    pthread_mutex_unlock(&mutex);
}

