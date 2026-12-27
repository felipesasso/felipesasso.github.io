/* Python Concurrency — quick-reference content
   Same format as go-concurrency/data.js: TOPIC_CATEGORIES maps category name →
   badge modifier class, and fields suffixed with `_pt` hold the Brazilian
   Portuguese text. Topics with an entry in TOPIC_ANIMATIONS get a live diagram. */

const TOPIC_CATEGORIES = {
    Basics: 'basics',
    'Threads & processes': 'channels',
    asyncio: 'patterns',
    Coordination: 'sync',
    Pitfalls: 'pitfalls',
};

const TOPIC_CATEGORIES_PT = {
    Basics: 'Básicos',
    'Threads & processes': 'Threads e processos',
    asyncio: 'asyncio',
    Coordination: 'Coordenação',
    Pitfalls: 'Armadilhas',
};

const TOPICS = [
    {
        id: 'choosing',
        name: 'Threads, Processes or asyncio?',
        name_pt: 'Threads, Processos ou asyncio?',
        category: 'Basics',
        complexity: 'Low',
        whenToUse: 'You know the program is slow but not which tool fits',
        whenToUse_pt: 'Você sabe que o programa está lento, mas não qual ferramenta usar',
        summary:
            'Start by asking what the program is waiting for. If it waits for a network, a disk or a database, the work is I/O-bound: threads and asyncio both help, because many waits can overlap. If the processor is busy computing, the work is CPU-bound: use processes, a library that does the work outside Python (such as NumPy), or a free-threaded build of Python.',
        summary_pt:
            'Comece perguntando o que o programa está esperando. Se ele espera a rede, o disco ou o banco de dados, o trabalho é limitado por I/O: threads e asyncio ajudam, porque várias esperas podem se sobrepor. Se o processador está ocupado calculando, o trabalho é limitado por CPU: use processos, uma biblioteca que faça o trabalho fora do Python (como NumPy) ou uma versão do Python sem GIL.',
        howItWorks: [
            'A few dozen waits, using ordinary blocking libraries: ThreadPoolExecutor.',
            'Hundreds or thousands of waits, using async libraries: asyncio.',
            'Heavy calculation in pure Python: ProcessPoolExecutor.',
            'Both at once: asyncio for the waiting, and a process pool for the calculation, joined with loop.run_in_executor.',
        ],
        howItWorks_pt: [
            'Algumas dezenas de esperas, com bibliotecas bloqueantes comuns: ThreadPoolExecutor.',
            'Centenas ou milhares de esperas, com bibliotecas assíncronas: asyncio.',
            'Cálculo pesado em Python puro: ProcessPoolExecutor.',
            'Os dois ao mesmo tempo: asyncio para as esperas e um pool de processos para o cálculo, unidos com loop.run_in_executor.',
        ],
        samples: [
            {
                label: 'The same interface for threads and processes',
                label_pt: 'A mesma interface para threads e processos',
                code: `import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

def wait(_):
    time.sleep(0.2)  # stands in for a network call

def compute(_):
    sum(i * i for i in range(2_000_000))

def timed(pool_class, work):
    start = time.perf_counter()
    with pool_class(max_workers=4) as pool:
        list(pool.map(work, range(4)))
    return time.perf_counter() - start

if __name__ == "__main__":
    for work in (wait, compute):
        for pool_class in (ThreadPoolExecutor, ProcessPoolExecutor):
            print(work.__name__, pool_class.__name__, f"{timed(pool_class, work):.2f}s")`,
            },
        ],
        watchOut: [
            'Measure first. A profiler such as cProfile often shows that a slow query or loop matters more than concurrency.',
            'Concurrency adds failure modes: timeouts, partial failures and shared data. If a plain loop is fast enough, keep it.',
        ],
        watchOut_pt: [
            'Meça antes. Um profiler como o cProfile muitas vezes mostra que uma consulta ou um laço lento importa mais que a concorrência.',
            'Concorrência traz novas formas de falhar: timeouts, falhas parciais e dados compartilhados. Se um laço simples é rápido o bastante, fique com ele.',
        ],
    },

    {
        id: 'gil',
        name: 'The GIL',
        name_pt: 'O GIL',
        category: 'Basics',
        complexity: 'Medium',
        whenToUse: 'You want to know why adding threads did not make a calculation faster',
        whenToUse_pt: 'Você quer saber por que adicionar threads não acelerou um cálculo',
        summary:
            'The global interpreter lock (GIL) lets only one thread run Python code at a time in the standard build of CPython. Threads still take turns, so a program stays responsive, but pure Python calculations do not get faster with more threads. The lock is released during blocking I/O, which is why threads work well for network and disk.',
        summary_pt:
            'O global interpreter lock (GIL) permite que só uma thread por vez execute código Python na versão padrão do CPython. As threads se revezam, então o programa continua respondendo, mas cálculos em Python puro não ficam mais rápidos com mais threads. A trava é liberada durante I/O bloqueante, e por isso threads funcionam bem para rede e disco.',
        howItWorks: [
            'A running thread is asked to give up the GIL about every 5 ms (sys.getswitchinterval()).',
            'Blocking I/O and time.sleep release it. So do some C extensions during long calculations, such as many NumPy operations.',
            'There is also a free-threaded build, without the GIL: experimental in Python 3.13 (PEP 703) and officially supported since 3.14 (PEP 779). It is still optional in 3.15: the standard build keeps the GIL.',
            'On that build, threads can run Python code on several cores at once. Single-threaded code runs a little slower: on average from about 1% (macOS on ARM) to 8% (Linux on x86-64), according to the Python 3.15 documentation.',
        ],
        howItWorks_pt: [
            'A thread em execução recebe um pedido para soltar o GIL a cada 5 ms, aproximadamente (sys.getswitchinterval()).',
            'I/O bloqueante e time.sleep liberam a trava. Algumas extensões em C também, durante cálculos longos, como muitas operações do NumPy.',
            'Existe também uma versão sem GIL (free-threaded): experimental no Python 3.13 (PEP 703) e oficialmente suportada desde o 3.14 (PEP 779). Ela continua opcional no 3.15: a versão padrão mantém o GIL.',
            'Nessa versão, threads podem executar código Python em vários núcleos ao mesmo tempo. Código com uma só thread roda um pouco mais devagar: em média de cerca de 1% (macOS em ARM) a 8% (Linux em x86-64), segundo a documentação do Python 3.15.',
        ],
        samples: [
            {
                label: 'Check which build you are running',
                label_pt: 'Descubra qual versão você está usando',
                code: `import sys
import sysconfig

free_threaded_build = bool(sysconfig.get_config_var("Py_GIL_DISABLED"))

# sys._is_gil_enabled() exists since Python 3.13
check = getattr(sys, "_is_gil_enabled", lambda: True)

print("free-threaded build:", free_threaded_build)
print("GIL active now:", check())`,
            },
        ],
        watchOut: [
            'The GIL does not make your code thread-safe: a thread can lose its turn in the middle of counter += 1.',
            'On a free-threaded build, importing a C extension that does not declare support turns the GIL back on, with a warning.',
            'This area is changing. Check the release notes of your Python version and the support of your libraries.',
        ],
        watchOut_pt: [
            'O GIL não torna seu código seguro para threads: uma thread pode perder a vez no meio de counter += 1.',
            'Na versão sem GIL, importar uma extensão em C que não declara suporte liga o GIL de novo, com um aviso.',
            'Este assunto está mudando. Confira as notas da sua versão do Python e o suporte das suas bibliotecas.',
        ],
    },

    {
        id: 'threads',
        name: 'Threads',
        name_pt: 'Threads',
        category: 'Threads & processes',
        complexity: 'Low',
        whenToUse: 'Several network, disk or database calls, using ordinary blocking libraries',
        whenToUse_pt: 'Várias chamadas de rede, disco ou banco de dados, com bibliotecas bloqueantes comuns',
        summary:
            'A thread runs a function alongside the rest of the program, sharing the same memory. ThreadPoolExecutor keeps a fixed number of threads, hands them work and gives you back results or exceptions. While one thread waits for a reply, it releases the GIL and another one runs.',
        summary_pt:
            'Uma thread executa uma função junto com o resto do programa, compartilhando a mesma memória. O ThreadPoolExecutor mantém um número fixo de threads, distribui o trabalho e devolve resultados ou exceções. Enquanto uma thread espera uma resposta, ela libera o GIL e outra executa.',
        howItWorks: [
            'pool.map(fn, items) returns results in the order of the items, whichever finishes first.',
            'pool.submit(fn, item) returns a Future; as_completed yields them as they finish.',
            'An exception inside a thread is kept in the Future and raised when you call result().',
            'Leaving the with block waits for all submitted work to finish.',
        ],
        howItWorks_pt: [
            'pool.map(fn, itens) devolve os resultados na ordem dos itens, não importa qual termine primeiro.',
            'pool.submit(fn, item) devolve um Future; as_completed entrega cada um conforme termina.',
            'Uma exceção dentro da thread fica guardada no Future e é lançada quando você chama result().',
            'Sair do bloco with espera todo o trabalho enviado terminar.',
        ],
        samples: [
            {
                label: 'Handle each result as it arrives',
                label_pt: 'Trate cada resultado quando ele chega',
                code: `import time
from concurrent.futures import ThreadPoolExecutor, as_completed

def fetch(name, seconds):
    time.sleep(seconds)  # stands in for a blocking request
    if name == "c":
        raise ConnectionError("server closed the connection")
    return f"{name}: ok"

jobs = {"a": 0.3, "b": 0.1, "c": 0.2}

with ThreadPoolExecutor(max_workers=3) as pool:
    futures = {pool.submit(fetch, n, s): n for n, s in jobs.items()}
    for future in as_completed(futures):
        try:
            print(future.result())
        except ConnectionError as error:
            print(f"{futures[future]}: failed ({error})")`,
            },
        ],
        watchOut: [
            'If you never call result(), exceptions disappear without a trace.',
            'A thread cannot be stopped from outside. Give every blocking call its own timeout.',
            'More threads are not always better: they can exceed the connection limit of the service you call.',
        ],
        watchOut_pt: [
            'Se você nunca chama result(), as exceções desaparecem sem deixar rastro.',
            'Não dá para parar uma thread por fora. Dê um timeout próprio a cada chamada bloqueante.',
            'Mais threads nem sempre é melhor: elas podem passar do limite de conexões do serviço que você chama.',
        ],
    },

    {
        id: 'processes',
        name: 'Processes',
        name_pt: 'Processos',
        category: 'Threads & processes',
        complexity: 'Medium',
        whenToUse: 'Heavy calculation in pure Python that should use several CPU cores',
        whenToUse_pt: 'Cálculo pesado em Python puro que deve usar vários núcleos da CPU',
        summary:
            'Each process is a separate Python interpreter with its own memory and its own GIL, so calculations really run at the same time on different cores. The price is that arguments and results are copied between processes, and starting a process takes time.',
        summary_pt:
            'Cada processo é um interpretador Python separado, com memória e GIL próprios, então os cálculos rodam mesmo ao mesmo tempo em núcleos diferentes. O preço é que argumentos e resultados são copiados entre os processos, e iniciar um processo leva tempo.',
        howItWorks: [
            'Arguments and results travel through pickle, so they must be picklable. A lambda is not.',
            'chunksize groups small items into one message, which cuts the copying cost.',
            'Changing a global variable in one process does not change it in the others.',
            'On macOS and Windows a new process starts from scratch and imports your module (spawn). On Linux, Python 3.14 changed the default from fork to forkserver.',
        ],
        howItWorks_pt: [
            'Argumentos e resultados passam pelo pickle, então precisam ser serializáveis. Uma lambda não é.',
            'chunksize agrupa itens pequenos em uma só mensagem, o que reduz o custo da cópia.',
            'Mudar uma variável global em um processo não muda nos outros.',
            'No macOS e no Windows, o processo novo começa do zero e importa seu módulo (spawn). No Linux, o Python 3.14 mudou o padrão de fork para forkserver.',
        ],
        samples: [
            {
                label: 'Split a calculation across cores',
                label_pt: 'Divida um cálculo entre os núcleos',
                code: `from concurrent.futures import ProcessPoolExecutor

def is_prime(n):
    return n > 1 and all(n % d for d in range(2, int(n**0.5) + 1))

def main():
    numbers = range(100_000, 101_000)
    with ProcessPoolExecutor() as pool:
        flags = pool.map(is_prime, numbers, chunksize=100)
        print(sum(flags), "primes")

# Needed: new processes import this file, and must not start the pool again.
if __name__ == "__main__":
    main()`,
            },
        ],
        watchOut: [
            'For short tasks, starting processes and copying data can take longer than the calculation.',
            'Without the __name__ guard, spawn and forkserver fail with a RuntimeError.',
            'Each process has its own copy of the data, so memory use multiplies.',
        ],
        watchOut_pt: [
            'Em tarefas curtas, iniciar processos e copiar dados pode demorar mais que o cálculo.',
            'Sem a verificação de __name__, spawn e forkserver falham com RuntimeError.',
            'Cada processo tem sua cópia dos dados, então o uso de memória se multiplica.',
        ],
    },

    {
        id: 'event-loop',
        name: 'Coroutines and the Event Loop',
        name_pt: 'Corrotinas e o Event Loop',
        category: 'asyncio',
        complexity: 'Medium',
        whenToUse: 'Many connections open at once, using libraries that support async',
        whenToUse_pt: 'Muitas conexões abertas ao mesmo tempo, com bibliotecas que suportam async',
        summary:
            'asyncio runs many tasks in a single thread. A task runs until it reaches an await that has to wait; then it gives control back to the event loop, which runs another task that is ready. Switching happens only at those points, and a waiting task costs very little, so thousands are practical.',
        summary_pt:
            'O asyncio executa muitas tarefas em uma única thread. Uma tarefa roda até chegar a um await que precise esperar; então ela devolve o controle ao event loop, que executa outra tarefa pronta. A troca só acontece nesses pontos, e uma tarefa em espera custa muito pouco, então milhares são viáveis.',
        howItWorks: [
            'Calling an async def function only creates a coroutine object. Nothing runs until it is awaited or turned into a task.',
            'await runs one coroutine and waits for it. Two awaits in a row happen one after the other.',
            'asyncio.create_task schedules a coroutine to run alongside the current one.',
            'asyncio.run starts the loop, runs the main coroutine and closes the loop at the end.',
        ],
        howItWorks_pt: [
            'Chamar uma função async def só cria um objeto corrotina. Nada executa até haver um await ou uma tarefa criada com ele.',
            'await executa uma corrotina e espera por ela. Dois awaits seguidos acontecem um depois do outro.',
            'asyncio.create_task agenda uma corrotina para rodar junto com a atual.',
            'asyncio.run inicia o loop, executa a corrotina principal e fecha o loop no fim.',
        ],
        samples: [
            {
                label: 'One after the other, and overlapping',
                label_pt: 'Uma depois da outra, e sobrepostas',
                code: `import asyncio
import time

async def call(seconds):
    await asyncio.sleep(seconds)  # stands in for an async request
    return seconds

async def main():
    start = time.perf_counter()
    await call(0.2)
    await call(0.2)
    print(f"one after the other: {time.perf_counter() - start:.1f}s")

    start = time.perf_counter()
    first = asyncio.create_task(call(0.2))
    second = asyncio.create_task(call(0.2))
    await first
    await second
    print(f"overlapping: {time.perf_counter() - start:.1f}s")

asyncio.run(main())`,
            },
        ],
        watchOut: [
            'Forgetting await gives "coroutine ... was never awaited" and the function does not run.',
            'Keep a reference to tasks from create_task. The loop holds only a weak one, so a forgotten task can be garbage-collected before it finishes.',
        ],
        watchOut_pt: [
            'Esquecer o await gera "coroutine ... was never awaited" e a função não executa.',
            'Guarde uma referência às tarefas criadas com create_task. O loop mantém só uma referência fraca, então uma tarefa esquecida pode ser coletada antes de terminar.',
        ],
    },

    {
        id: 'task-groups',
        name: 'TaskGroup and gather',
        name_pt: 'TaskGroup e gather',
        category: 'asyncio',
        complexity: 'Medium',
        whenToUse: 'You start several async calls and need all the results, or a clean stop if one fails',
        whenToUse_pt: 'Você inicia várias chamadas assíncronas e precisa de todos os resultados, ou de uma parada limpa se uma falhar',
        summary:
            'asyncio.TaskGroup (Python 3.11+) starts tasks and does not leave the block until all of them end. If one fails, it cancels the others and raises the errors together. asyncio.gather is the older option: it returns a list of results, but when one call fails the others keep running.',
        summary_pt:
            'asyncio.TaskGroup (Python 3.11+) inicia tarefas e só sai do bloco quando todas terminam. Se uma falha, ele cancela as outras e lança os erros juntos. asyncio.gather é a opção mais antiga: devolve uma lista de resultados, mas quando uma chamada falha as outras continuam rodando.',
        howItWorks: [
            'Inside the block, tg.create_task starts a task; after the block, task.result() is ready.',
            'Errors arrive in an ExceptionGroup, handled with except*.',
            'gather keeps results in the order of its arguments, not of completion.',
            'gather(..., return_exceptions=True) puts exceptions in the result list, which is useful when failures are independent.',
        ],
        howItWorks_pt: [
            'Dentro do bloco, tg.create_task inicia uma tarefa; depois do bloco, task.result() está pronto.',
            'Os erros chegam em um ExceptionGroup, tratado com except*.',
            'gather mantém os resultados na ordem dos argumentos, não na de conclusão.',
            'gather(..., return_exceptions=True) coloca as exceções na lista de resultados, útil quando as falhas são independentes.',
        ],
        samples: [
            {
                label: 'One failure cancels the rest',
                label_pt: 'Uma falha cancela o resto',
                code: `import asyncio

async def load(name, seconds, fail=False):
    try:
        await asyncio.sleep(seconds)
        if fail:
            raise ValueError(f"{name} failed")
        return name
    except asyncio.CancelledError:
        print(f"{name} cancelled")
        raise

async def main():
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(load("profile", 0.1))
            tg.create_task(load("orders", 0.2, fail=True))
            tg.create_task(load("history", 5))
    except* ValueError as group:
        print("errors:", [str(e) for e in group.exceptions])

asyncio.run(main())`,
            },
            {
                label: 'gather with independent failures',
                label_pt: 'gather com falhas independentes',
                code: `import asyncio

async def ping(host):
    await asyncio.sleep(0.05)
    if host == "b":
        raise TimeoutError("no answer")
    return "up"

async def main():
    hosts = ["a", "b", "c"]
    results = await asyncio.gather(*(ping(h) for h in hosts), return_exceptions=True)
    for host, result in zip(hosts, results):
        print(host, "down" if isinstance(result, Exception) else result)

asyncio.run(main())`,
            },
        ],
        watchOut: [
            'A plain except ValueError does not catch an ExceptionGroup that contains a ValueError.',
            'After gather raises, the remaining calls may still change data in the background.',
        ],
        watchOut_pt: [
            'Um except ValueError comum não captura um ExceptionGroup que contém um ValueError.',
            'Depois que gather lança um erro, as chamadas restantes ainda podem alterar dados em segundo plano.',
        ],
    },

    {
        id: 'timeouts',
        name: 'Timeouts and Cancellation',
        name_pt: 'Timeouts e Cancelamento',
        category: 'asyncio',
        complexity: 'High',
        whenToUse: 'A call may never answer, or the user gave up',
        whenToUse_pt: 'Uma chamada pode nunca responder, ou o usuário desistiu',
        summary:
            'Cancelling a task raises CancelledError inside it, at the await where it is waiting. The task can use finally to close what it opened, and then it ends. asyncio.timeout (Python 3.11+) does this for a block of code and turns the cancellation into a TimeoutError.',
        summary_pt:
            'Cancelar uma tarefa lança CancelledError dentro dela, no await em que ela está esperando. A tarefa pode usar finally para fechar o que abriu e então termina. asyncio.timeout (Python 3.11+) faz isso para um bloco de código e transforma o cancelamento em TimeoutError.',
        howItWorks: [
            'task.cancel() only asks. The task sees it at the next await that waits.',
            'CancelledError is a BaseException, so except Exception does not catch it.',
            'Code in finally runs before the task ends, and may itself use await.',
        ],
        howItWorks_pt: [
            'task.cancel() só faz o pedido. A tarefa percebe no próximo await que esperar.',
            'CancelledError é uma BaseException, então except Exception não a captura.',
            'O código em finally roda antes de a tarefa terminar, e pode usar await.',
        ],
        samples: [
            {
                label: 'Give up after a time limit',
                label_pt: 'Desista depois de um tempo limite',
                code: `import asyncio

async def slow_report():
    print("opening connection")
    try:
        await asyncio.sleep(10)
        return "report"
    finally:
        print("closing connection")  # runs even when cancelled

async def main():
    try:
        async with asyncio.timeout(0.2):
            print(await slow_report())
    except TimeoutError:
        print("took too long")

asyncio.run(main())`,
            },
        ],
        watchOut: [
            'If you catch CancelledError to clean up, raise it again. Swallowing it breaks timeout and TaskGroup.',
            'A blocking call such as time.sleep cannot be cancelled, because the loop never gets control.',
            'Cancelling your side does not undo work the server has already started.',
        ],
        watchOut_pt: [
            'Se você captura CancelledError para limpar algo, lance de novo. Engolir a exceção quebra timeout e TaskGroup.',
            'Uma chamada bloqueante como time.sleep não pode ser cancelada, porque o loop nunca recebe o controle.',
            'Cancelar do seu lado não desfaz o trabalho que o servidor já começou.',
        ],
    },

    {
        id: 'queues',
        name: 'Queues',
        name_pt: 'Filas',
        category: 'Coordination',
        complexity: 'Medium',
        whenToUse: 'One part produces work, another consumes it, and they run at different speeds',
        whenToUse_pt: 'Uma parte produz trabalho, outra consome, e elas têm velocidades diferentes',
        summary:
            'A queue hands items safely from producers to consumers. With maxsize, a fast producer waits when the queue is full, so memory use stays limited. There is one kind for each model: queue.Queue for threads, asyncio.Queue for tasks and multiprocessing.Queue for processes.',
        summary_pt:
            'Uma fila entrega itens com segurança dos produtores aos consumidores. Com maxsize, um produtor rápido espera quando a fila está cheia, então o uso de memória fica limitado. Existe um tipo para cada modelo: queue.Queue para threads, asyncio.Queue para tarefas e multiprocessing.Queue para processos.',
        howItWorks: [
            'put waits while the queue is full, and get waits while it is empty.',
            'Each item goes to exactly one consumer.',
            'Consumers call task_done for each item, and join waits until every item is done.',
            'To stop consumers, send one None for each. Python 3.13 also added shutdown() to queue.Queue and asyncio.Queue.',
        ],
        howItWorks_pt: [
            'put espera enquanto a fila está cheia, e get espera enquanto ela está vazia.',
            'Cada item vai para exatamente um consumidor.',
            'Os consumidores chamam task_done a cada item, e join espera até todos estarem prontos.',
            'Para parar os consumidores, envie um None para cada um. O Python 3.13 também adicionou shutdown() a queue.Queue e asyncio.Queue.',
        ],
        samples: [
            {
                label: 'Two consumers, one bounded queue',
                label_pt: 'Dois consumidores, uma fila limitada',
                code: `import queue
import threading
import time

jobs = queue.Queue(maxsize=3)

def consumer(name, seconds):
    while (job := jobs.get()) is not None:
        time.sleep(seconds)  # do the work
        print(f"{name} finished job {job}")

speeds = {"A": 0.05, "B": 0.12}
workers = [threading.Thread(target=consumer, args=item) for item in speeds.items()]
for w in workers:
    w.start()

for job in range(6):
    jobs.put(job)   # waits here while the queue is full
for _ in workers:
    jobs.put(None)  # one stop signal per consumer
for w in workers:
    w.join()`,
            },
        ],
        watchOut: [
            'asyncio.Queue is not thread-safe. From another thread, use loop.call_soon_threadsafe.',
            'Without maxsize, a queue can grow until memory runs out.',
            'If a consumer dies from an exception, a producer can wait forever on a full queue.',
        ],
        watchOut_pt: [
            'asyncio.Queue não é segura entre threads. A partir de outra thread, use loop.call_soon_threadsafe.',
            'Sem maxsize, uma fila pode crescer até acabar a memória.',
            'Se um consumidor morre por uma exceção, um produtor pode esperar para sempre em uma fila cheia.',
        ],
    },

    {
        id: 'semaphores',
        name: 'Semaphores',
        name_pt: 'Semáforos',
        category: 'Coordination',
        complexity: 'Low',
        whenToUse: 'You have many tasks but may only make a few calls at the same time',
        whenToUse_pt: 'Você tem muitas tarefas, mas só pode fazer algumas chamadas ao mesmo tempo',
        summary:
            'A semaphore counts free places. Each task takes one before it starts and gives it back at the end; when none is free, the next task waits. It is the simplest way to respect the connection limit of an API or database while creating as many tasks as you like.',
        summary_pt:
            'Um semáforo conta vagas livres. Cada tarefa ocupa uma antes de começar e devolve no fim; quando não há vaga, a próxima espera. É a forma mais simples de respeitar o limite de conexões de uma API ou banco de dados criando quantas tarefas você quiser.',
        howItWorks: [
            'async with takes a place and always gives it back, even if the code raises.',
            'asyncio.Semaphore is for tasks and threading.Semaphore is for threads. They are not interchangeable.',
            'It limits how many run at once, not how many run per second.',
        ],
        howItWorks_pt: [
            'async with ocupa uma vaga e sempre a devolve, mesmo se o código lançar uma exceção.',
            'asyncio.Semaphore é para tarefas e threading.Semaphore é para threads. Eles não são intercambiáveis.',
            'Ele limita quantas rodam ao mesmo tempo, não quantas rodam por segundo.',
        ],
        samples: [
            {
                label: 'At most two at a time',
                label_pt: 'No máximo duas por vez',
                code: `import asyncio

active = 0
peak = 0

async def download(places, n):
    global active, peak
    async with places:
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.05)
        active -= 1
        return n

async def main():
    places = asyncio.Semaphore(2)
    done = await asyncio.gather(*(download(places, n) for n in range(6)))
    print("finished:", done, "most at once:", peak)

asyncio.run(main())`,
            },
        ],
        watchOut: [
            'To respect a limit such as "100 requests per minute", you need a rate limiter as well.',
            'A task that takes a place and then waits for another task needing one can block forever.',
        ],
        watchOut_pt: [
            'Para respeitar um limite como "100 requisições por minuto", você também precisa de um rate limiter.',
            'Uma tarefa que ocupa uma vaga e espera por outra que precisa de vaga pode travar para sempre.',
        ],
    },

    {
        id: 'locks',
        name: 'Locks and Race Conditions',
        name_pt: 'Locks e Condições de Corrida',
        category: 'Pitfalls',
        complexity: 'High',
        whenToUse: 'Two threads change the same data',
        whenToUse_pt: 'Duas threads alteram os mesmos dados',
        summary:
            'counter += 1 reads the value, adds one and writes it back. If two threads both read before either writes, one update is lost. A lock lets only one thread at a time into that section. The GIL does not prevent this, because threads can switch between the steps.',
        summary_pt:
            'counter += 1 lê o valor, soma um e grava de volta. Se duas threads leem antes de qualquer uma gravar, uma atualização se perde. Um lock permite só uma thread por vez nesse trecho. O GIL não evita isso, porque as threads podem trocar entre os passos.',
        howItWorks: [
            'with lock: acquires the lock and always releases it, even if the code raises.',
            'Everyone who touches the data must use the same lock. It protects by agreement, not automatically.',
            'asyncio code has the same problem when there is an await between reading and writing; use asyncio.Lock.',
            'Often the better fix is not to share: return values from the workers and combine them in one place.',
        ],
        howItWorks_pt: [
            'with lock: obtém o lock e sempre o libera, mesmo se o código lançar uma exceção.',
            'Todos que mexem nos dados precisam usar o mesmo lock. Ele protege por acordo, não automaticamente.',
            'Código asyncio tem o mesmo problema quando há um await entre ler e gravar; use asyncio.Lock.',
            'Muitas vezes é melhor não compartilhar: devolva valores dos workers e junte tudo em um só lugar.',
        ],
        samples: [
            {
                label: 'A lost update, and the fix',
                label_pt: 'Uma atualização perdida, e a correção',
                code: `import threading
import time

class Account:
    def __init__(self):
        self.balance = 0
        self.lock = threading.Lock()

    def deposit_unsafe(self, amount):
        current = self.balance
        time.sleep(0.001)  # makes the thread switch easy to see
        self.balance = current + amount

    def deposit(self, amount):
        with self.lock:
            self.deposit_unsafe(amount)

for name in ("deposit_unsafe", "deposit"):
    account = Account()
    threads = [threading.Thread(target=getattr(account, name), args=(1,)) for _ in range(50)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    print(name, account.balance)`,
            },
        ],
        watchOut: [
            'Two locks taken in opposite orders by two threads block both forever. Always take them in the same order.',
            'Do not hold a lock during a network call: every other thread waits for it.',
            'A race may pass every test and still fail in production.',
        ],
        watchOut_pt: [
            'Dois locks obtidos em ordens opostas por duas threads travam as duas para sempre. Obtenha sempre na mesma ordem.',
            'Não segure um lock durante uma chamada de rede: todas as outras threads esperam por ele.',
            'Uma condição de corrida pode passar em todos os testes e ainda falhar em produção.',
        ],
    },

    {
        id: 'blocking-the-loop',
        name: 'Blocking the Event Loop',
        name_pt: 'Bloquear o Event Loop',
        category: 'Pitfalls',
        complexity: 'Medium',
        whenToUse: 'An async server freezes for everyone when one request is slow',
        whenToUse_pt: 'Um servidor assíncrono congela para todos quando uma requisição é lenta',
        summary:
            'All tasks share one thread, so a call that blocks it stops every task. Typical causes are time.sleep, a non-async database or HTTP library, reading large files and long calculations. Move blocking calls to a thread with asyncio.to_thread (Python 3.9+), and calculations to a process.',
        summary_pt:
            'Todas as tarefas dividem uma thread, então uma chamada que a bloqueia para todas elas. Causas comuns são time.sleep, uma biblioteca de banco ou HTTP não assíncrona, a leitura de arquivos grandes e cálculos longos. Mova chamadas bloqueantes para uma thread com asyncio.to_thread (Python 3.9+), e cálculos para um processo.',
        howItWorks: [
            'Writing async def does not make the code inside non-blocking. Only an await that waits gives control back.',
            'asyncio.to_thread(fn, *args) runs fn in a thread and lets the loop continue.',
            'For CPU work, use loop.run_in_executor with a ProcessPoolExecutor.',
            'asyncio.run(main(), debug=True) logs every step that holds the loop for more than 100 ms.',
        ],
        howItWorks_pt: [
            'Escrever async def não torna o código de dentro não bloqueante. Só um await que espera devolve o controle.',
            'asyncio.to_thread(fn, *args) executa fn em uma thread e deixa o loop continuar.',
            'Para trabalho de CPU, use loop.run_in_executor com um ProcessPoolExecutor.',
            'asyncio.run(main(), debug=True) registra cada passo que segura o loop por mais de 100 ms.',
        ],
        samples: [
            {
                label: 'See the freeze, then fix it',
                label_pt: 'Veja o congelamento e depois a correção',
                code: `import asyncio
import time

async def heartbeat():
    longest = 0
    last = time.perf_counter()
    try:
        while True:
            await asyncio.sleep(0.01)
            now = time.perf_counter()
            longest = max(longest, now - last)
            last = now
    except asyncio.CancelledError:
        return longest

async def main():
    beat = asyncio.create_task(heartbeat())
    await asyncio.sleep(0.05)
    time.sleep(0.3)  # blocks every task
    await asyncio.sleep(0.05)
    beat.cancel()
    print(f"blocking call: loop frozen for {await beat:.2f}s")

    beat = asyncio.create_task(heartbeat())
    await asyncio.sleep(0.05)
    await asyncio.to_thread(time.sleep, 0.3)
    beat.cancel()
    print(f"in a thread: longest pause {await beat:.2f}s")

asyncio.run(main())`,
            },
        ],
        watchOut: [
            'to_thread helps with waiting. For pure Python calculation the GIL still makes the loop compete with the thread.',
            'Creating many threads this way can exhaust the default pool; limit them with a semaphore.',
        ],
        watchOut_pt: [
            'to_thread ajuda em esperas. Em cálculo com Python puro, o GIL ainda faz o loop competir com a thread.',
            'Muitas chamadas assim podem esgotar o pool padrão; limite-as com um semáforo.',
        ],
    },
];
