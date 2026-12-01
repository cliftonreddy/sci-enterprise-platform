import os

bind         = "0.0.0.0:5000"
workers      = int(os.environ.get("WEB_CONCURRENCY", 5))
worker_class = "gevent"
timeout      = 120
capture_output = True
accesslog    = "-"
