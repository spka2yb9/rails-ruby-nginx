#region base
FROM ruby:3.4.13-slim AS base
WORKDIR /app
ENV RAILS_ENV=production BUNDLE_DEPLOYMENT=1 BUNDLE_PATH=/gems
RUN apt-get update && \
    apt-get install -y --no-install-recommends libmariadb3 && \
    rm -rf /var/lib/apt/lists/*
#endregion

#region build
FROM base AS build
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
      build-essential default-libmysqlclient-dev libyaml-dev pkg-config
COPY Gemfile Gemfile.lock ./
RUN bundle install
COPY . .
#endregion

#region final
FROM base
RUN useradd --uid 1000 --create-home rails
COPY --from=build /gems /gems
COPY --from=build --chown=rails:rails /app /app
USER rails
CMD ["bundle", "exec", "puma", "-C", "config/puma.rb"]
#endregion
