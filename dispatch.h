#pragma once
#include "elevator.h"

void configure_dispatch(int nearest);
void register_floor(int elevator, int floor);

int wait_for_request(int elevator);
void stop_dispatch(void);
