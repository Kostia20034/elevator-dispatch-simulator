CFLAGS=-lpthread -g -O0
FILES=elevator

all: elevator

elevator: main.c dispatch.c dispatch.h elevator.h
	gcc main.c dispatch.c -o $@ $(CFLAGS)

clean:
	rm -f $(FILES) *.o

