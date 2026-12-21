-- Local development only. Each service gets its own role and database so that
-- no service can read another service's data.
CREATE ROLE keycloak LOGIN PASSWORD 'keycloak';
CREATE DATABASE keycloak OWNER keycloak;

CREATE ROLE identity LOGIN CREATEDB PASSWORD 'identity';
CREATE DATABASE identity OWNER identity;

CREATE ROLE organization LOGIN CREATEDB PASSWORD 'organization';
CREATE DATABASE organization OWNER organization;

CREATE ROLE finance LOGIN CREATEDB PASSWORD 'finance';
CREATE DATABASE finance OWNER finance;

CREATE ROLE budget LOGIN CREATEDB PASSWORD 'budget';
CREATE DATABASE budget OWNER budget;

CREATE ROLE capture LOGIN CREATEDB PASSWORD 'capture';
CREATE DATABASE capture OWNER capture;
